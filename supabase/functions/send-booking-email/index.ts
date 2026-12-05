// send-booking-email: booking confirmation emails through Resend.
//
// Callers:
//  - the database trigger bookings_confirmed_email (pg_net), header x-email-hook-secret,
//    body { booking_id, kind: 'confirmation' }
//  - public.count_booking_payment (pg_net, same secret) when a payment is counted but the booking
//    is not fully paid: body { booking_id, kind: 'partial', payment_id } -> "รับชำระบางส่วนแล้ว",
//    with the customer's pay page link (needs PUBLIC_SITE_URL, e.g. https://book.example.com)
//  - admins (Google sign-in listed in public.admins), with their user JWT:
//      { action: 'send', booking_id, kind: 'resend' }  -> send again ("ส่งอีเมลอีกครั้ง")
//      { action: 'preview', booking_id }               -> { subject, html, text }, nothing sent
//      { action: 'test', booking_id, to }              -> sends with "[ทดสอบ] ", booking untouched
//      { action: 'status' }                            -> Resend domain status, redirect, recent logs
//
// Secrets: RESEND_API_KEY (required to send), EMAIL_FROM (optional), EMAIL_REDIRECT_TO (optional:
// every email goes there instead), PUBLIC_SITE_URL (the booking site, for pay-page links), EMAIL_HOOK_SECRET (optional: else read from Vault through
// public.email_hook_secret()). Deploy with --no-verify-jwt; this function checks callers itself.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { type EmailBooking, renderConfirmation } from './template.ts'
import { M7, missingM7, renderMayucard7 } from './mayucard7.ts'
import { renderPartial } from './partial.ts'

const DOMAIN = 'event.impiko.com'
const DAILY_LIMIT = 100
const QR_URL = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/${M7.qrPath}`

type TemplateId = 'default' | 'mayucard7'
const templateOf = (t: unknown): TemplateId => (t === 'mayucard7' ? 'mayucard7' : 'default')

/** Preview and test sends can pick a template; real confirmations and resends use 'default'. */
function render(b: EmailBooking, t: TemplateId) {
  if (t === 'mayucard7')
    return { ...renderMayucard7(b, QR_URL), missing: missingM7(b) }
  return { ...renderConfirmation(b), missing: [] as string[] }
}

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

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } }
)

const env = (k: string) => Deno.env.get(k)?.trim() || null
const fromAddress = () => env('EMAIL_FROM') ?? `MAYUCARD <booking@${DOMAIN}>`
const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function hookSecret() {
  const fromEnv = env('EMAIL_HOOK_SECRET')
  if (fromEnv) return fromEnv
  const { data } = await db.rpc('email_hook_secret')
  return (data as string | null) ?? null
}

// ---------------------------------------------------------------- data

type BookingRow = {
  id: string
  booking_no: string
  customer_name: string
  shop_name: string | null
  email: string | null
  total_amount: number
  power_fee: number
  needs_power: boolean
  status: string
  paid_amount: number
  pay_token: string
  expires_at: string | null
  confirmed_at: string | null
  confirmation_email_sent_at: string | null
  event:
    | (NonNullable<EmailBooking['event']> & {
        installment_min_percent: number | null
        installment_due_at: string | null
      })
    | null
  booking_tables: {
    price: number
    table: { code: string; zone: { name: string } | null } | null
  }[]
}

async function loadBooking(id: string): Promise<BookingRow | null> {
  const { data, error } = await db
    .from('bookings')
    .select(
      'id, booking_no, customer_name, shop_name, email, total_amount, power_fee, needs_power, status, ' +
        'paid_amount, pay_token, expires_at, confirmed_at, confirmation_email_sent_at, ' +
        'event:events(name, venue, starts_at, ends_at, contact_email, contact_line, installment_min_percent, installment_due_at), ' +
        'booking_tables(price, table:tables(code, zone:zones(name)))'
    )
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data as unknown as BookingRow | null
}

const toEmailBooking = (b: BookingRow): EmailBooking => ({
  booking_no: b.booking_no,
  customer_name: b.customer_name,
  shop_name: b.shop_name,
  total_amount: b.total_amount,
  power_fee: b.power_fee,
  needs_power: b.needs_power,
  event: b.event,
  tables: b.booking_tables
    .map((t) => ({
      code: t.table?.code ?? '-',
      zone: t.table?.zone?.name ?? null,
      price: t.price,
    }))
    .sort((a, c) => a.code.localeCompare(c.code, 'th', { numeric: true })),
})

// ---------------------------------------------------------------- sending

type Kind = 'confirmation' | 'resend' | 'test' | 'partial'
type SendResult = {
  ok: boolean
  id: string | null
  error: string | null
  to: string | null
  subject: string
}

async function deliver(opts: {
  bookingId: string | null
  kind: Kind
  intended: string | null
  subject: string
  html: string
  text: string
  replyTo: string | null
  idempotencyKey?: string
}): Promise<SendResult> {
  const redirect = env('EMAIL_REDIRECT_TO')
  const to = redirect ?? opts.intended
  const subject = redirect
    ? `[ถึง: ${opts.intended ?? '-'}] ${opts.subject}`
    : opts.subject
  const key = env('RESEND_API_KEY')

  let result: SendResult
  if (!opts.intended)
    result = { ok: false, id: null, error: 'การจองนี้ไม่มีอีเมลลูกค้า', to, subject }
  else if (!key)
    result = {
      ok: false,
      id: null,
      error: 'ยังไม่ได้ตั้งค่า RESEND_API_KEY ใน Edge Function secrets',
      to,
      subject,
    }
  else {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          ...(opts.idempotencyKey && { 'Idempotency-Key': opts.idempotencyKey }),
        },
        body: JSON.stringify({
          from: fromAddress(),
          to: [to],
          subject,
          html: opts.html,
          text: opts.text,
          ...(opts.replyTo && { reply_to: opts.replyTo }),
        }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        id?: string
        message?: string
        name?: string
      }
      result = res.ok
        ? { ok: true, id: body.id ?? null, error: null, to, subject }
        : {
            ok: false,
            id: null,
            error: `Resend ตอบ ${res.status}: ${body.message ?? body.name ?? 'ไม่ทราบสาเหตุ'}`,
            to,
            subject,
          }
    } catch (e) {
      result = {
        ok: false,
        id: null,
        error: `ติดต่อ Resend ไม่ได้: ${(e as Error).message}`,
        to,
        subject,
      }
    }
  }

  await db.from('email_logs').insert({
    booking_id: opts.bookingId,
    to_email: result.to,
    intended_email: opts.intended,
    subject: result.subject,
    kind: opts.kind,
    status: result.ok ? 'sent' : 'failed',
    resend_id: result.id,
    error: result.error,
  })
  return result
}

/** Send the confirmation (or a resend) and record the outcome on the booking. */
async function sendForBooking(b: BookingRow, kind: 'confirmation' | 'resend') {
  const mail = renderConfirmation(toEmailBooking(b))
  const r = await deliver({
    bookingId: b.id,
    kind,
    intended: b.email?.trim() || null,
    ...mail,
    replyTo: b.event?.contact_email?.trim() || null,
    // a booking can be confirmed again after a table change: one key per confirmation
    idempotencyKey:
      kind === 'confirmation'
        ? `confirmation-${b.id}-${b.confirmed_at ?? ''}`
        : undefined,
  })
  await db
    .from('bookings')
    .update(
      r.ok
        ? {
            confirmation_email_status: 'sent',
            confirmation_email_error: null,
            confirmation_email_sent_at: new Date().toISOString(),
            confirmation_email_id: r.id,
          }
        : {
            confirmation_email_status: 'failed',
            confirmation_email_error: r.error,
          }
    )
    .eq('id', b.id)
  return r
}

/** "รับชำระบางส่วนแล้ว": paid / remaining / due date and the pay link. Booking columns untouched. */
async function sendPartial(b: BookingRow, paymentId: string | null) {
  let justPaid: number | null = null
  if (paymentId) {
    const { data } = await db
      .from('booking_payments')
      .select('amount')
      .eq('id', paymentId)
      .eq('booking_id', b.id)
      .maybeSingle()
    if (data) justPaid = Number(data.amount)
  }
  const site = env('PUBLIC_SITE_URL')?.replace(/\/+$/, '') ?? null
  const mail = renderPartial({
    booking_no: b.booking_no,
    customer_name: b.customer_name,
    shop_name: b.shop_name,
    total_amount: b.total_amount,
    paid_amount: Number(b.paid_amount),
    just_paid: justPaid,
    min_percent: b.event?.installment_min_percent ?? null,
    hold_until: b.status === 'pending_payment' ? b.expires_at : null,
    due_at: b.event?.installment_due_at ?? null,
    event_name: b.event?.name ?? null,
    pay_url: site ? `${site}/pay/${b.pay_token}` : null,
  })
  return deliver({
    bookingId: b.id,
    kind: 'partial',
    intended: b.email?.trim() || null,
    ...mail,
    replyTo: b.event?.contact_email?.trim() || null,
    idempotencyKey: paymentId ? `partial-${paymentId}` : undefined,
  })
}

// ---------------------------------------------------------------- status

async function resendGet(path: string, key: string) {
  const res = await fetch(`https://api.resend.com${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  })
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok)
    throw new Error(
      `Resend ตอบ ${res.status}: ${String(body.message ?? body.name ?? '')}`
    )
  return body
}

async function status() {
  const key = env('RESEND_API_KEY')
  let domain: unknown = null
  let domainError: string | null = null
  if (!key) domainError = 'ยังไม่ได้ตั้งค่า RESEND_API_KEY'
  else {
    try {
      const list = (await resendGet('/domains', key)) as {
        data?: { id: string; name: string }[]
      }
      const found = list.data?.find((d) => d.name === DOMAIN)
      if (!found) domainError = `ไม่พบโดเมน ${DOMAIN} ในบัญชี Resend`
      else domain = await resendGet(`/domains/${found.id}`, key)
    } catch (e) {
      domainError = (e as Error).message
    }
  }

  // start of today in Bangkok (UTC+7, no DST)
  const bkk = 7 * 3600 * 1000
  const dayStart = new Date(
    Math.floor((Date.now() + bkk) / 86400000) * 86400000 - bkk
  ).toISOString()
  const [{ data: logs }, { count }] = await Promise.all([
    db
      .from('email_logs')
      .select(
        'id, booking_id, to_email, intended_email, subject, kind, status, resend_id, error, created_at, booking:bookings(booking_no)'
      )
      .order('created_at', { ascending: false })
      .limit(20),
    db
      .from('email_logs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('created_at', dayStart),
  ])

  return {
    domain_name: DOMAIN,
    domain,
    domain_error: domainError,
    has_api_key: !!key,
    from: fromAddress(),
    redirect_to: env('EMAIL_REDIRECT_TO'),
    logs: logs ?? [],
    today_sent: count ?? 0,
    daily_limit: DAILY_LIMIT,
    templates: [
      { id: 'default', label: 'แบบเดิม (ใช้กับอีเมลจริง)' },
      { id: 'mayucard7', label: 'MAYUCARD 7 (ทดสอบ)' },
    ],
    qr_url: QR_URL,
  }
}

// ---------------------------------------------------------------- handler

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const body = (await req.json().catch(() => ({}))) as {
    action?: string
    booking_id?: string
    payment_id?: string
    kind?: string
    to?: string
    template?: string
  }

  // ---- database trigger
  const given = req.headers.get('x-email-hook-secret')
  if (given) {
    const secret = await hookSecret()
    if (!secret || !sameText(given, secret))
      return json({ error: 'bad hook secret' }, 401)
    if (!body.booking_id) return json({ error: 'booking_id required' }, 400)
    const b = await loadBooking(body.booking_id)
    if (!b) return json({ error: 'booking not found' }, 404)
    if (body.kind === 'partial') {
      if (Number(b.paid_amount) >= b.total_amount)
        return json({ skipped: 'fully paid' })
      if (!['pending_payment', 'partially_paid'].includes(b.status))
        return json({ skipped: `status ${b.status}` })
      const r = await sendPartial(b, body.payment_id ?? null)
      return json(r, r.ok ? 200 : 502)
    }
    if (b.status !== 'confirmed') return json({ skipped: 'not confirmed' })
    if (b.confirmation_email_sent_at) return json({ skipped: 'already sent' })
    const r = await sendForBooking(b, 'confirmation')
    return json(r, r.ok ? 200 : 502)
  }

  // ---- admins
  const token =
    req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const { data: who } = await db.auth.getUser(token)
  if (!who?.user) return json({ error: 'ต้องเข้าสู่ระบบก่อน' }, 401)
  const { data: ok } = await db.rpc('is_admin_user', {
    p_user_id: who.user.id,
  })
  if (!ok) return json({ error: 'เฉพาะแอดมินเท่านั้น' }, 403)

  try {
    if (body.action === 'status') return json(await status())

    if (!body.booking_id) return json({ error: 'เลือกการจองก่อน' }, 400)
    const b = await loadBooking(body.booking_id)
    if (!b) return json({ error: 'ไม่พบการจองนี้' }, 404)

    const template = templateOf(body.template)
    if (body.action === 'preview')
      return json({ template, ...render(toEmailBooking(b), template) })

    if (body.action === 'test') {
      const to = body.to?.trim() ?? ''
      if (!isEmail(to)) return json({ error: 'อีเมลปลายทางไม่ถูกต้อง' }, 400)
      const { missing, ...mail } = render(toEmailBooking(b), template)
      if (missing.length)
        return json({ error: `ข้อมูลไม่ครบ: ${missing.join(', ')}` }, 400)
      const r = await deliver({
        bookingId: b.id,
        kind: 'test',
        intended: to,
        ...mail,
        subject: `[ทดสอบ] ${mail.subject}`,
        replyTo: b.event?.contact_email?.trim() || null,
      })
      return json(r)
    }

    if (body.action === 'send') {
      if (b.status !== 'confirmed')
        return json({ error: 'ส่งได้เฉพาะการจองที่ยืนยันแล้ว' }, 400)
      return json(await sendForBooking(b, 'resend'))
    }

    return json(
      { error: 'action ต้องเป็น send, preview, test หรือ status' },
      400
    )
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
