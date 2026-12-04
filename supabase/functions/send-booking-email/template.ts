// Booking confirmation email: pure functions, no Deno or network, so it can be unit tested.

export type EmailBooking = {
  booking_no: string
  customer_name: string
  shop_name: string | null
  total_amount: number
  power_fee: number
  needs_power: boolean
  event: {
    name: string
    venue: string | null
    starts_at: string | null
    ends_at: string | null
    contact_email: string | null
    contact_line: string | null
  } | null
  tables: { code: string; zone: string | null; price: number }[]
}

export type RenderedEmail = { subject: string; html: string; text: string }

const TZ = 'Asia/Bangkok'
const BRAND = '#d9232a'

export const escapeHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export const baht = (n: number) => `${n.toLocaleString('th-TH')} บาท`

const dayFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const timeFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** "วันเสาร์ที่ 5 ธันวาคม พ.ศ. 2569 เวลา 10:00–18:00 น." in Bangkok time; null when no start. */
export function eventDateText(
  startsAt: string | null,
  endsAt: string | null
): string | null {
  if (!startsAt) return null
  const s = new Date(startsAt)
  if (Number.isNaN(s.getTime())) return null
  const sDay = dayFmt.format(s)
  const sTime = timeFmt.format(s)
  const e = endsAt ? new Date(endsAt) : null
  if (!e || Number.isNaN(e.getTime())) return `${sDay} เวลา ${sTime} น.`
  const eDay = dayFmt.format(e)
  const eTime = timeFmt.format(e)
  if (sDay === eDay) return `${sDay} เวลา ${sTime}–${eTime} น.`
  return `${sDay} ${sTime} น. – ${eDay} ${eTime} น.`
}

export const subjectFor = (b: EmailBooking) =>
  `ยืนยันการจอง ${b.booking_no}${b.event?.name ? ` – ${b.event.name}` : ''}`

/** LINE OA ids (@xxx) become an add-friend link; anything else (a phone number) stays text. */
function lineLink(v: string): string | null {
  const t = v.trim()
  if (/^@[\w.-]+$/.test(t))
    return `https://line.me/R/ti/p/${encodeURIComponent(t)}`
  return null
}

function phoneLink(v: string): string | null {
  const digits = v.replace(/[\s-]/g, '')
  return /^\+?\d{9,12}$/.test(digits) ? `tel:${digits}` : null
}

export function renderConfirmation(b: EmailBooking): RenderedEmail {
  const ev = b.event
  const when = ev ? eventDateText(ev.starts_at, ev.ends_at) : null
  const showPower = b.needs_power && b.power_fee > 0
  const contactEmail = ev?.contact_email?.trim() || null
  const contactLine = ev?.contact_line?.trim() || null
  const e = escapeHtml

  // ------------------------------------------------------------ html
  const row = (left: string, right: string, strong = false) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid #eee;${strong ? 'font-weight:700;' : ''}">${left}</td>` +
    `<td align="right" style="padding:10px 0;border-bottom:1px solid #eee;white-space:nowrap;${strong ? 'font-weight:700;' : ''}">${right}</td></tr>`

  const tableRows = b.tables
    .map((t) =>
      row(
        `<strong>${e(t.code)}</strong>${t.zone ? ` <span style="color:#666;">· โซน ${e(t.zone)}</span>` : ''}`,
        e(baht(t.price))
      )
    )
    .join('')

  const contactItems: string[] = []
  if (contactEmail)
    contactItems.push(
      `อีเมล: <a href="mailto:${e(contactEmail)}" style="color:${BRAND};">${e(contactEmail)}</a>`
    )
  if (contactLine) {
    const href = lineLink(contactLine) ?? phoneLink(contactLine)
    const label = lineLink(contactLine) ? 'LINE' : 'ติดต่อ'
    contactItems.push(
      href
        ? `${label}: <a href="${e(href)}" style="color:${BRAND};">${e(contactLine)}</a>`
        : `${label}: ${e(contactLine)}`
    )
  }

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(subjectFor(b))}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Sarabun,'Noto Sans Thai',Tahoma,Arial,sans-serif;color:#18181b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td align="center" style="background:${BRAND};padding:20px 24px;">
<div style="font-size:28px;font-weight:800;letter-spacing:4px;color:#ffffff;">MAYUCARD</div>
</td></tr>
<tr><td style="padding:28px 24px 8px;text-align:center;">
<div style="font-size:16px;color:#16a34a;font-weight:700;">✓ ยืนยันการจองเรียบร้อย</div>
<div style="font-size:14px;color:#666;margin-top:12px;">หมายเลขการจอง</div>
<div style="font-size:34px;font-weight:800;letter-spacing:2px;margin-top:4px;">${e(b.booking_no)}</div>
</td></tr>
<tr><td style="padding:16px 24px;">
${ev ? `<div style="font-size:18px;font-weight:700;">${e(ev.name)}</div>` : ''}
${when ? `<div style="font-size:14px;color:#444;margin-top:4px;">${e(when)}</div>` : ''}
${ev?.venue ? `<div style="font-size:14px;color:#444;margin-top:2px;">${e(ev.venue)}</div>` : ''}
</td></tr>
<tr><td style="padding:0 24px 8px;font-size:14px;">
${b.shop_name ? `<div><span style="color:#666;">ร้าน / แบรนด์:</span> <strong>${e(b.shop_name)}</strong></div>` : ''}
<div><span style="color:#666;">ผู้จอง:</span> ${e(b.customer_name)}</div>
</td></tr>
<tr><td style="padding:8px 24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
${tableRows}
${showPower ? row('ค่าไฟฟ้า', e(baht(b.power_fee))) : ''}
${row('ยอดที่ชำระแล้ว', e(baht(b.total_amount)), true)}
</table>
</td></tr>
${
  contactItems.length
    ? `<tr><td style="padding:0 24px 20px;">
<div style="background:#fafafa;border:1px solid #eee;border-radius:8px;padding:12px 14px;font-size:14px;">
<div style="font-weight:700;margin-bottom:4px;">ติดต่อผู้จัดงาน</div>
${contactItems.map((c) => `<div>${c}</div>`).join('\n')}
</div>
</td></tr>`
    : ''
}
<tr><td style="padding:0 24px 24px;font-size:12px;color:#888;text-align:center;">
กรุณาแสดงหมายเลขการจองนี้ที่จุดลงทะเบียนในวันงาน<br>อีเมลนี้ส่งอัตโนมัติ
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`

  // ------------------------------------------------------------ text
  const lines = [
    'MAYUCARD',
    'ยืนยันการจองเรียบร้อย',
    '',
    `หมายเลขการจอง: ${b.booking_no}`,
  ]
  if (ev) lines.push(`งาน: ${ev.name}`)
  if (when) lines.push(`วันเวลา: ${when}`)
  if (ev?.venue) lines.push(`สถานที่: ${ev.venue}`)
  lines.push('')
  if (b.shop_name) lines.push(`ร้าน / แบรนด์: ${b.shop_name}`)
  lines.push(`ผู้จอง: ${b.customer_name}`, '')
  for (const t of b.tables)
    lines.push(`โต๊ะ ${t.code}${t.zone ? ` (โซน ${t.zone})` : ''}: ${baht(t.price)}`)
  if (showPower) lines.push(`ค่าไฟฟ้า: ${baht(b.power_fee)}`)
  lines.push(`ยอดที่ชำระแล้ว: ${baht(b.total_amount)}`)
  if (contactEmail || contactLine) {
    lines.push('', 'ติดต่อผู้จัดงาน')
    if (contactEmail) lines.push(`อีเมล: ${contactEmail}`)
    if (contactLine) lines.push(`LINE / โทร: ${contactLine}`)
  }
  lines.push('', 'กรุณาแสดงหมายเลขการจองนี้ที่จุดลงทะเบียนในวันงาน')

  return { subject: subjectFor(b), html, text: lines.join('\n') }
}
