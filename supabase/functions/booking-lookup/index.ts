// booking-lookup: a customer finds their "ชำระเพิ่ม" page with booking no. + phone.
//
// Body: { "booking_no": "MC…", "phone": "08…" }
//   -> 200 { token }            found: open /pay/<token>
//   -> 404 { error }            no booking with that number and phone
//   -> 429 { error }            too many failed tries (10 per IP or 5 per booking no. in 15 min)
// The limit lives in public.pay_lookup (service_role only), so it holds across function instances.
// Anyone may call it; deploy with --no-verify-jwt or keep JWT checks on (the anon key is enough).
import { createClient } from 'npm:@supabase/supabase-js@2'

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

/** The caller's address as the Supabase edge sees it (first hop of x-forwarded-for). */
function clientIp(req: Request) {
  const fwd = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return (
    fwd ||
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    'unknown'
  ).slice(0, 64)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const body = (await req.json().catch(() => ({}))) as {
    booking_no?: unknown
    phone?: unknown
  }
  const bookingNo = typeof body.booking_no === 'string' ? body.booking_no : ''
  const phone = typeof body.phone === 'string' ? body.phone : ''
  if (!bookingNo.trim() || !phone.trim())
    return json({ error: 'กรอกเลขจองและเบอร์โทร' }, 400)

  const { data, error } = await db.rpc('pay_lookup', {
    p_booking_no: bookingNo.slice(0, 40),
    p_phone: phone.slice(0, 40),
    p_ip: clientIp(req),
  })
  if (error) {
    if (error.message.includes('too many attempts'))
      return json(
        { error: 'ลองผิดหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่' },
        429
      )
    return json({ error: 'ค้นหาไม่ได้ในตอนนี้ ลองใหม่อีกครั้ง' }, 500)
  }
  if (!data) return json({ error: 'ไม่พบเลขจองนี้ หรือเบอร์โทรไม่ตรง' }, 404)
  return json({ token: data })
})
