// slip2go-admin: the Slip2Go monitor page for admins. Keeps the Slip2Go key on the server.
//
// GET-like call, JSON body { "action": "account" }
//   -> Slip2Go GET /api/account/info (package, tokens, credit, QR quota)
// multipart form: action=verify, file=<slip image>, and optionally
//   amount, account_no, account_name, not_before (ISO) to run the same checks as verify-slip
//   -> Slip2Go POST /api/verify-slip/qr-image/info. Test only: nothing is saved, no booking changes.
//
// JSON body { "action": "mock" }
//   -> { allowed: boolean }: whether verify-slip accepts made-up results (SLIP2GO_ALLOW_MOCK)
//
// Only signed-in users listed in public.admins may call it. Deploy with --no-verify-jwt;
// the function checks the user's token itself.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { judge, type Slip2GoResult } from '../verify-slip/checks.ts'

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

/** Call Slip2Go, trying "Bearer <key>" first and the bare key if that is refused (401001). */
async function callSlip2Go(
  url: string,
  key: string,
  init: { method: 'GET' | 'POST'; body?: () => BodyInit; json?: boolean }
) {
  const attempt = async (authorization: string) => {
    const started = performance.now()
    const res = await fetch(url, {
      method: init.method,
      headers: {
        Authorization: authorization,
        ...(init.json && { 'Content-Type': 'application/json' }),
      },
      body: init.body?.(),
    })
    const text = await res.text()
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      body = {
        code: String(res.status),
        message: 'Slip2Go did not answer with JSON',
        text,
      }
    }
    return {
      httpStatus: res.status,
      ms: Math.round(performance.now() - started),
      auth: authorization.startsWith('Bearer ') ? 'Bearer <key>' : '<key>',
      body: body as Slip2GoResult & Record<string, unknown>,
    }
  }
  const first = await attempt(`Bearer ${key}`)
  if (String(first.body?.code) !== '401001') return first
  return attempt(key)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const apiUrl = Deno.env.get('SLIP2GO_API_URL')?.replace(/\/+$/, '')
  const apiKey = Deno.env.get('SLIP2GO_SECRET_KEY')
  // admins only
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } }
  )
  const token =
    req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const { data: who } = await db.auth.getUser(token)
  if (!who?.user) return json({ error: 'ต้องเข้าสู่ระบบก่อน' }, 401)
  const { data: admin } = await db
    .from('admins')
    .select('user_id')
    .eq('user_id', who.user.id)
    .maybeSingle()
  if (!admin) return json({ error: 'เฉพาะแอดมินเท่านั้น' }, 403)

  const isForm = req.headers
    .get('content-type')
    ?.includes('multipart/form-data')
  const form = isForm ? await req.formData() : null
  const action = form
    ? String(form.get('action') ?? '')
    : (await req.json().catch(() => ({}))).action

  // test mode needs no Slip2Go key, so answer it first
  if (action === 'mock')
    return json({ allowed: Deno.env.get('SLIP2GO_ALLOW_MOCK') === 'true' })

  if (!apiUrl || !apiKey)
    return json(
      { error: 'ยังไม่ได้ตั้งค่า SLIP2GO_API_URL หรือ SLIP2GO_SECRET_KEY' },
      500
    )

  if (action === 'account') {
    const r = await callSlip2Go(`${apiUrl}/api/account/info`, apiKey, {
      method: 'GET',
      json: true,
    })
    return json({ endpoint: 'GET /api/account/info', ...r })
  }

  if (action === 'verify' && form) {
    const file = form.get('file')
    if (!(file instanceof File)) return json({ error: 'แนบรูปสลิปด้วย' }, 400)
    if (file.size > 8 * 1024 * 1024)
      return json({ error: 'รูปใหญ่เกิน 8MB' }, 400)

    const r = await callSlip2Go(
      `${apiUrl}/api/verify-slip/qr-image/info`,
      apiKey,
      {
        method: 'POST',
        // a fresh body per attempt: a sent FormData stream cannot be reused
        body: () => {
          const out = new FormData()
          out.append('file', file, file.name || 'slip.jpg')
          return out
        },
      }
    )

    // Optional: run the same checks the booking flow uses, against what the admin typed.
    const amount = Number(form.get('amount') || NaN)
    let verdict = null
    if (Number.isFinite(amount)) {
      let usedElsewhere = false
      const ref = r.body?.data?.transRef
      if (ref) {
        const { count } = await db
          .from('payment_slips')
          .select('id', { count: 'exact', head: true })
          .eq('trans_ref', ref)
          .eq('verify_status', 'passed')
        usedElsewhere = (count ?? 0) > 0
      }
      verdict = judge(
        r.body,
        {
          amount,
          accountNo: String(form.get('account_no') || '') || null,
          accountName: String(form.get('account_name') || '') || null,
          notBefore:
            String(form.get('not_before') || '') || '1970-01-01T00:00:00Z',
        },
        usedElsewhere
      )
    }
    return json({
      endpoint: 'POST /api/verify-slip/qr-image/info',
      ...r,
      verdict,
    })
  }

  return json({ error: 'action ต้องเป็น account หรือ verify' }, 400)
})
