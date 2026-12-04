// verify-slip: check a payment slip with Slip2Go and confirm the booking when it passes.
//
// Body: { "slip_id": "<uuid>" } or { "booking_id": "<uuid>" } (its newest unchecked slip),
//       plus optional "mock": "pass" | "fail" | "error" from the dev-mode toggle.
// Each slip is sent to Slip2Go once; a slip that ended in "error" can be checked again.
//
// Secrets (supabase/functions/.env locally, `supabase secrets set` when hosted):
//   SLIP2GO_API_URL       API host from the Slip2Go dashboard, without a trailing slash
//   SLIP2GO_SECRET_KEY    API secret from the Slip2Go dashboard
//   SLIP2GO_AUTO_APPROVE  "false" to only check and leave confirming to admins (default true)
//   SLIP2GO_AUTO_REJECT   "false" to leave failed slips to admins (default true: reject them
//                         and give the customer the event's hold time to send a new slip;
//                         the 3rd failed slip cancels the booking and frees its tables)
//   SLIP2GO_ALLOW_MOCK    TEST ONLY: "true" lets a request's "mock" skip Slip2Go (no quota) and
//                         make up that result, labelled [MOCK] with code MOCK. Anyone can send
//                         "mock", so delete this before real customers book.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  judge,
  MOCK_CODE,
  MOCK_LABEL,
  mockMode,
  mockResult,
  type Slip2GoResult,
  type Verdict,
} from './checks.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const apiUrl = Deno.env.get('SLIP2GO_API_URL')?.replace(/\/+$/, '')
  const apiKey = Deno.env.get('SLIP2GO_SECRET_KEY')
  const autoApprove = Deno.env.get('SLIP2GO_AUTO_APPROVE') !== 'false'
  const autoReject = Deno.env.get('SLIP2GO_AUTO_REJECT') !== 'false'
  const body = await req.json().catch(() => ({}))
  // a mock from the dev toggle counts only when the server allows it
  const asked =
    Deno.env.get('SLIP2GO_ALLOW_MOCK') === 'true' ? mockMode(body.mock) : null
  const mock = asked === 'invalid' ? null : asked
  if (!mock && (!apiUrl || !apiKey))
    return json({ error: 'Slip2Go is not configured' }, 500)

  const slipId =
    typeof body.slip_id === 'string' && UUID.test(body.slip_id)
      ? body.slip_id
      : null
  const bookingId =
    typeof body.booking_id === 'string' && UUID.test(body.booking_id)
      ? body.booking_id
      : null
  if (!slipId && !bookingId)
    return json({ error: 'slip_id or booking_id is required' }, 400)

  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } }
  )

  // Claim the slip so two calls never pay Slip2Go twice for it.
  let claim = db
    .from('payment_slips')
    .update({ verify_status: 'checking' })
    .eq('status', 'pending')
    .or('verify_status.is.null,verify_status.eq.error')
  claim = slipId ? claim.eq('id', slipId) : claim.eq('booking_id', bookingId!)
  const { data: claimed, error: claimErr } = await claim.select(
    'id, booking_id, image_path, created_at'
  )
  if (claimErr) return json({ error: claimErr.message }, 500)
  if (!claimed?.length)
    return json({ result: 'skipped', message: 'ไม่มีสลิปที่รอตรวจ' })
  claimed.sort((a, b) => b.created_at.localeCompare(a.created_at))
  // with booking_id, check the newest slip and give older ones back
  const slip = claimed[0]
  if (claimed.length > 1)
    await db
      .from('payment_slips')
      .update({ verify_status: null })
      .in(
        'id',
        claimed.slice(1).map((s) => s.id)
      )

  const finish = async (
    v: Verdict,
    raw: Slip2GoResult | null
  ): Promise<Verdict> => {
    const d = raw?.data
    const { error } = await db
      .from('payment_slips')
      .update({
        verify_status: v.status,
        verify_code: mock ? MOCK_CODE : (raw?.code ?? null),
        verify_message: v.message,
        verify_raw: raw,
        verified_at: new Date().toISOString(),
        ...(d && {
          trans_ref: d.transRef ?? null,
          verified_amount: d.amount ?? null,
          receiver_name: d.receiver?.account?.name ?? null,
          receiver_account:
            d.receiver?.account?.bank?.account ??
            d.receiver?.account?.proxy?.account ??
            null,
          sender_name: d.sender?.account?.name ?? null,
          // what the bank says replaces what the customer typed
          ...(typeof d.amount === 'number' && { amount: Math.round(d.amount) }),
          ...(d.dateTime && { transferred_at: d.dateTime }),
        }),
      })
      .eq('id', slip.id)
    // 23505: another slip with this transfer passed at the same moment
    if (error?.code === '23505' && v.status === 'passed')
      return finish(
        { status: 'failed', message: 'สลิปนี้เคยถูกใช้ไปแล้ว' },
        raw
      )
    if (error) throw new Error(error.message)
    return v
  }

  try {
    const { data: booking, error: bErr } = await db
      .from('bookings')
      .select(
        'id, total_amount, created_at, event:events(bank_account_no, bank_account_name)'
      )
      .eq('id', slip.booking_id)
      .single()
    if (bErr || !booking) throw new Error(bErr?.message ?? 'booking not found')
    const event = (
      Array.isArray(booking.event) ? booking.event[0] : booking.event
    ) as {
      bank_account_no: string | null
      bank_account_name: string | null
    } | null

    const { data: image, error: imgErr } = await db.storage
      .from('slips')
      .download(slip.image_path)
    if (imgErr || !image)
      throw new Error(imgErr?.message ?? 'slip image not found')

    const expected = {
      amount: booking.total_amount,
      accountNo: event?.bank_account_no ?? null,
      accountName: event?.bank_account_name ?? null,
      notBefore: booking.created_at,
    }

    // No Slip2Go conditions: we check amount, account and reuse ourselves, so a re-check
    // after an "error" is not mistaken for a duplicate slip.
    const form = new FormData()
    const ext = slip.image_path.split('.').pop() || 'jpg'
    form.append('file', image, `slip.${ext}`)
    const send = async (authorization: string) => {
      const res = await fetch(`${apiUrl}/api/verify-slip/qr-image/info`, {
        method: 'POST',
        headers: { Authorization: authorization },
        body: form,
      })
      return (await res.json().catch(() => ({
        code: String(res.status),
        message: 'Slip2Go did not answer with JSON',
      }))) as Slip2GoResult
    }
    // The guide is unclear on "Bearer <key>" vs the bare key; 401001 (token mismatch)
    // costs nothing, so try the other form once.
    let raw: Slip2GoResult
    if (mock) {
      raw = mockResult(mock, expected, slip.id)
    } else {
      raw = await send(`Bearer ${apiKey}`)
      if (String(raw.code) === '401001') raw = await send(apiKey!)
    }

    let usedElsewhere = false
    if (raw.data?.transRef) {
      const { count } = await db
        .from('payment_slips')
        .select('id', { count: 'exact', head: true })
        .eq('trans_ref', raw.data.transRef)
        .eq('verify_status', 'passed')
        .neq('id', slip.id)
      usedElsewhere = (count ?? 0) > 0
    }

    const verdict = judge(raw, expected, usedElsewhere)
    if (mock) verdict.message = MOCK_LABEL + verdict.message
    const saved = await finish(verdict, raw)

    if (saved.status === 'passed' && autoApprove) {
      const { error } = await db.rpc('auto_approve_slip', {
        p_slip_id: slip.id,
      })
      if (error) {
        // the slip is fine but the booking could not be confirmed (e.g. cancelled meanwhile)
        await db
          .from('payment_slips')
          .update({
            verify_message: `สลิปถูกต้อง แต่ยืนยันอัตโนมัติไม่ได้: ${error.message}`,
          })
          .eq('id', slip.id)
        return json({
          result: 'passed',
          confirmed: false,
          message: saved.message,
        })
      }
      return json({
        result: 'passed',
        confirmed: true,
        message: saved.message,
        ...(mock && { mock }),
      })
    }
    if (saved.status === 'failed' && autoReject) {
      const { data, error } = await db.rpc('auto_reject_slip', {
        p_slip_id: slip.id,
        p_reason: saved.message,
      })
      const r = (Array.isArray(data) ? data[0] : data) as {
        retry_until: string | null
        cancelled: boolean
        attempts: number
      } | null
      if (!error && r)
        return json({
          result: 'failed',
          confirmed: false,
          rejected: true,
          cancelled: r.cancelled,
          attempts: r.attempts,
          attempts_left: Math.max(0, 3 - r.attempts),
          retry_until: r.retry_until,
          message: saved.message,
        })
    }
    return json({
      result: saved.status,
      confirmed: false,
      message: saved.message,
    })
  } catch (e) {
    const message =
      (mock ? MOCK_LABEL : '') +
      `ตรวจสลิปอัตโนมัติไม่สำเร็จ: ${(e as Error).message}`
    // never leave the slip stuck in "checking"
    await db
      .from('payment_slips')
      .update({
        verify_status: 'error',
        verify_message: message,
        verified_at: new Date().toISOString(),
      })
      .eq('id', slip.id)
    return json({ result: 'error', confirmed: false, message })
  }
})
