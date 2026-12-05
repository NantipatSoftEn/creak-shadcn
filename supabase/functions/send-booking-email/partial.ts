// "รับชำระบางส่วนแล้ว" email: sent each time a payment is counted while the booking is not
// fully paid. Pure: no Deno or network, so it can be unit tested.
import { type RenderedEmail, baht, escapeHtml as e } from './template.ts'

export type PartialEmail = {
  booking_no: string
  customer_name: string
  shop_name: string | null
  total_amount: number
  paid_amount: number
  /** what this payment added */
  just_paid: number | null
  /** the event's minimum (installment_min_percent), null without installments */
  min_percent: number | null
  /** when the booking is still below the minimum: tables are held until then */
  hold_until: string | null
  /** the event's "pay in full by" date */
  due_at: string | null
  event_name: string | null
  /** the customer's pay page, null when the site URL is not configured */
  pay_url: string | null
}

const TZ = 'Asia/Bangkok'
const BRAND = '#d9232a'

const whenFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: TZ,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function thaiDateTime(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : `${whenFmt.format(d)} น.`
}

const money = (n: number) => baht(Math.round(Number(n) * 100) / 100)

export function partialFigures(p: PartialEmail) {
  const paid = Number(p.paid_amount)
  const remaining = Math.max(0, p.total_amount - paid)
  const minAmount =
    p.min_percent == null
      ? p.total_amount
      : Math.ceil((p.total_amount * p.min_percent) / 100)
  return { paid, remaining, minAmount, shortOfMin: Math.max(0, minAmount - paid) }
}

export const subjectPartial = (p: PartialEmail) =>
  `รับชำระบางส่วนแล้ว ${p.booking_no}${p.event_name ? ` – ${p.event_name}` : ''}`

export function renderPartial(p: PartialEmail): RenderedEmail {
  const f = partialFigures(p)
  const due = thaiDateTime(p.due_at)
  const hold = f.shortOfMin > 0 ? thaiDateTime(p.hold_until) : null

  const lines: [string, string][] = []
  if (p.just_paid != null) lines.push(['รับชำระครั้งนี้', money(p.just_paid)])
  lines.push(['ยอดรวมที่ต้องชำระ', money(p.total_amount)])
  lines.push(['ชำระแล้วทั้งหมด', money(f.paid)])
  lines.push(['คงเหลือ', money(f.remaining)])

  const notes: string[] = []
  if (p.min_percent == null)
    notes.push(`ยังต้องชำระอีก ${money(f.remaining)}`)
  else if (f.shortOfMin > 0)
    notes.push(
      `ยังขาดอีก ${money(f.shortOfMin)} ถึงยอดขั้นต่ำ ${money(f.minAmount)}` +
        (hold ? ` กรุณาโอนเพิ่มภายใน ${hold} มิฉะนั้นโต๊ะอาจถูกปล่อย` : '')
    )
  else notes.push('ชำระถึงยอดขั้นต่ำแล้ว โต๊ะของคุณถูกล็อกไว้ให้')
  if (due) notes.push(`กรุณาชำระส่วนที่เหลือให้ครบภายใน ${due}`)

  const row = (l: string, r: string, strong = false) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;${strong ? 'font-weight:700;' : ''}">${e(l)}</td>` +
    `<td align="right" style="padding:8px 0;border-bottom:1px solid #eee;white-space:nowrap;${strong ? 'font-weight:700;' : ''}">${e(r)}</td></tr>`

  const html = `<!doctype html><html lang="th"><body style="margin:0;background:#f5f5f5;font-family:Sarabun,Tahoma,sans-serif;color:#1a1a1a;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 4px;color:${BRAND};font-weight:700;letter-spacing:1px;">${e(p.event_name ?? 'MAYUCARD')}</p>
<h1 style="margin:0 0 16px;font-size:22px;">รับชำระบางส่วนแล้ว</h1>
<p style="margin:0 0 16px;">เรียนคุณ ${e(p.customer_name)}${p.shop_name ? ` (${e(p.shop_name)})` : ''}<br>
เราได้รับเงินสำหรับการจอง <strong>${e(p.booking_no)}</strong> แล้ว</p>
<table width="100%" cellpadding="0" cellspacing="0">${lines.map(([l, r], i) => row(l, r, i === lines.length - 1)).join('')}</table>
${notes.map((n) => `<p style="margin:16px 0 0;">${e(n)}</p>`).join('')}
${
  p.pay_url
    ? `<p style="margin:24px 0 8px;text-align:center;"><a href="${e(p.pay_url)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;padding:12px 28px;border-radius:999px;font-weight:700;">ชำระเพิ่ม / ดูประวัติการชำระ</a></p>
<p style="margin:0;font-size:12px;color:#666;text-align:center;word-break:break-all;">${e(p.pay_url)}</p>
<p style="margin:8px 0 0;font-size:12px;color:#666;text-align:center;">ลิงก์นี้เป็นของการจองคุณเท่านั้น กรุณาอย่าส่งต่อ</p>`
    : ''
}
<p style="margin:24px 0 0;font-size:13px;color:#666;">การจองจะได้รับการยืนยันเมื่อชำระครบ และจะมีอีเมลยืนยันส่งถึงคุณอีกครั้ง</p>
</td></tr></table></td></tr></table></body></html>`

  const text = [
    `รับชำระบางส่วนแล้ว – การจอง ${p.booking_no}`,
    '',
    ...lines.map(([l, r]) => `${l}: ${r}`),
    '',
    ...notes,
    ...(p.pay_url
      ? ['', `ชำระเพิ่ม / ดูประวัติการชำระ: ${p.pay_url}`, '(ลิงก์นี้เป็นของการจองคุณเท่านั้น)']
      : []),
    '',
    'การจองจะได้รับการยืนยันเมื่อชำระครบ และจะมีอีเมลยืนยันส่งถึงคุณอีกครั้ง',
  ].join('\n')

  return { subject: subjectPartial(p), html, text }
}
