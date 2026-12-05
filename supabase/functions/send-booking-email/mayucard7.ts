// MAYUCARD 7 (Christmas Party) booking confirmation email, from the brief
// "MAYUCARD-7-Booking-Confirmation-Brief-TH.docx". Event details are fixed for this event;
// booking details come from the booking. Pure: no Deno or network, so it can be unit tested.
import { type EmailBooking, type RenderedEmail, escapeHtml as e } from './template.ts'

export const M7 = {
  title: 'MAYUCARD 7',
  theme: 'CHRISTMAS PARTY',
  kind: 'TRADING CARD & COLLECTIBLES EVENT',
  dates: '19–20 ธันวาคม 2569',
  venue: 'Terminal 21 Rama 3 ชั้น LG',
  hours: 'เวลาจัดงาน 12:00–22:00 น.',
  tradeNight: 'Trade Night 19:00–22:00 น.',
  lineGroup: 'MAYUCARD [VENDORS]',
  lineUrl:
    'https://line.me/ti/g2/MSSfummnjE1zbL-59AA6JOrgpzdalkqsf-F2cw?utm_source=invitation&utm_medium=link_copy&utm_campaign=default',
  qrPath: 'email-assets/mayucard7/line-vendors-qr.jpg',
}

const GREEN = '#0b4d2c'
const GREEN_DARK = '#073820'
const RED = '#b3122a'
const GOLD = '#d4a72c'
const INK = '#1a1a1a'
const MUTED = '#5b5b5b'

/** 1,400 บาท / 1,400.50 บาท: two decimals only when there are satang. */
export function bahtM7(n: number): string {
  const v = Number(n) || 0
  const hasSatang = Math.round(v * 100) % 100 !== 0
  return `${v.toLocaleString('th-TH', {
    minimumFractionDigits: hasSatang ? 2 : 0,
    maximumFractionDigits: 2,
  })} บาท`
}

export const subjectM7 = (b: EmailBooking) =>
  `ยืนยันการจองบูธสำเร็จ – ${M7.title} – ${b.booking_no}`

/** Required data that is missing; the test page shows these, a send with any is refused. */
export function missingM7(b: EmailBooking): string[] {
  const m: string[] = []
  if (!b.booking_no?.trim()) m.push('หมายเลขการจอง')
  if (!b.customer_name?.trim()) m.push('ชื่อผู้จอง')
  if (!b.shop_name?.trim()) m.push('ชื่อร้านค้า / แบรนด์')
  if (!b.tables.length) m.push('หมายเลขบูธ')
  return m
}

/** @param qrUrl public URL of the LINE group QR image */
export function renderMayucard7(b: EmailBooking, qrUrl: string): RenderedEmail {
  const showPower = b.needs_power && b.power_fee > 0
  const subject = subjectM7(b)
  const wrap = 'word-break:break-word;overflow-wrap:anywhere;'

  const row = (label: string, value: string, strong = false) =>
    `<tr>
<td valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid #ece6d6;color:${MUTED};font-size:15px;line-height:22px;width:38%;">${label}</td>
<td valign="top" style="padding:10px 0;border-bottom:1px solid #ece6d6;color:${INK};font-size:16px;line-height:22px;${strong ? 'font-weight:700;' : ''}${wrap}">${value}</td>
</tr>`

  const booths = b.tables
    .map(
      (t) =>
        `<div style="${wrap}"><strong>${e(t.code)}</strong>${t.zone ? ` · โซน ${e(t.zone)}` : ''}</div>`
    )
    .join('')

  const section = (title: string, body: string) =>
    `<tr><td style="padding:8px 24px 4px;">
<div style="font-size:18px;line-height:26px;font-weight:700;color:${GREEN};border-left:4px solid ${GOLD};padding-left:10px;margin:12px 0 8px;">${title}</div>
${body}
</td></tr>`

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3efe4;font-family:Sarabun,'Noto Sans Thai',Tahoma,Arial,sans-serif;color:${INK};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;">ยืนยันการจองบูธ ${e(b.booking_no)} เรียบร้อยแล้ว เข้ากลุ่ม ${e(M7.lineGroup)} เพื่อรับข่าวก่อนวันงาน</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3efe4;">
<tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">

<tr><td align="center" bgcolor="${GREEN}" style="background:${GREEN};padding:28px 20px 22px;border-bottom:6px solid ${RED};">
<div style="font-size:40px;line-height:46px;font-weight:800;letter-spacing:2px;color:#ffffff;">MAYUCARD <span style="color:${GOLD};">7</span></div>
<div style="font-size:16px;line-height:24px;font-weight:700;letter-spacing:4px;color:${GOLD};margin-top:6px;">${M7.theme}</div>
<div style="font-size:12px;line-height:18px;letter-spacing:1px;color:#e7efe9;margin-top:2px;">${M7.kind}</div>
</td></tr>

<tr><td align="center" style="padding:26px 24px 6px;">
<div style="font-size:22px;line-height:30px;font-weight:700;color:${GREEN};">✓ ยืนยันการจองบูธเรียบร้อยแล้ว</div>
<div style="font-size:16px;line-height:25px;color:${INK};margin-top:10px;">ขอบคุณที่ร่วมเป็นส่วนหนึ่งของงาน ${M7.title} ทีมงานได้รับการชำระเงินและยืนยันการจองบูธของท่านเรียบร้อยแล้ว</div>
</td></tr>

<tr><td align="center" style="padding:14px 24px 8px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border:2px dashed ${GOLD};border-radius:10px;">
<tr><td align="center" style="padding:12px 22px;">
<div style="font-size:14px;line-height:20px;color:${MUTED};">หมายเลขการจอง</div>
<div style="font-size:30px;line-height:38px;font-weight:800;letter-spacing:1px;color:${RED};-webkit-user-select:all;user-select:all;${wrap}">${e(b.booking_no)}</div>
</td></tr>
</table>
</td></tr>

${section(
  'รายละเอียดการจอง',
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${row('ร้านค้า / แบรนด์', e(b.shop_name?.trim() || '-'))}
${row('ชื่อผู้จอง', e(b.customer_name))}
${row('หมายเลขบูธ / โซน', booths || '-')}
${showPower ? row('ค่าไฟฟ้า (ต่อร้าน)', e(bahtM7(b.power_fee))) : ''}
${row('ยอดที่ชำระแล้ว', e(bahtM7(b.total_amount)), true)}
</table>`
)}

${section(
  'รายละเอียดงาน',
  `<div style="font-size:16px;line-height:26px;color:${INK};">
<div><strong>${M7.dates}</strong></div>
<div>${M7.venue}</div>
<div>${M7.hours}</div>
<div style="color:${RED};font-weight:700;">${M7.tradeNight}</div>
</div>`
)}

${section(
  `เข้าร่วมกลุ่ม ${M7.lineGroup}`,
  `<div style="font-size:16px;line-height:25px;color:${INK};">ขอเชิญร้านค้าเข้าร่วมกลุ่ม LINE OpenChat เพื่อประสานงานกับทีมผู้จัดงานและรับข้อมูลเรื่องเวลาเข้าจัดบูธ การขนย้ายสินค้า จุดลงทะเบียนและรับป้าย Vendor ที่จอดรถ และประกาศก่อนวันงาน</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 6px;">
<tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" bgcolor="${GREEN}" style="background:${GREEN};border-radius:8px;">
<a href="${e(M7.lineUrl)}" target="_blank" style="display:inline-block;padding:13px 26px;min-height:18px;font-size:16px;line-height:18px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;border:1px solid ${GREEN_DARK};">เข้าร่วมกลุ่ม ${M7.lineGroup}</a>
</td></tr>
</table>
</td></tr>
</table>
<div style="font-size:14px;line-height:22px;color:${MUTED};text-align:center;">หากกดลิงก์ไม่ได้ กรุณาสแกน QR Code ด้านล่าง</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0;">
<tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:14px;border:1px solid #e5e5e5;border-radius:8px;">
<img src="${e(qrUrl)}" width="200" height="200" alt="QR Code กลุ่ม LINE ${M7.lineGroup}" style="display:block;width:200px;height:200px;border:0;background:#ffffff;">
</td></tr>
</table>
</td></tr>
</table>
<div style="font-size:15px;line-height:24px;color:${INK};">กรุณาตั้งชื่อในกลุ่มให้ตรงกับชื่อร้านค้าที่ลงทะเบียน เพื่อให้ทีมงานประสานงานได้สะดวก</div>`
)}

${section(
  'การลงทะเบียนวันงาน',
  `<div style="font-size:16px;line-height:25px;color:${INK};">กรุณาเก็บอีเมลฉบับนี้ไว้เป็นหลักฐาน และแสดงหมายเลขการจองแก่เจ้าหน้าที่ที่จุดลงทะเบียน Vendor</div>`
)}

<tr><td align="center" style="padding:22px 24px 8px;">
<div style="font-size:18px;line-height:26px;font-weight:700;color:${GREEN};">แล้วพบกันที่ ${M7.title}!</div>
<div style="font-size:14px;line-height:22px;font-weight:700;color:${INK};margin-top:6px;">MAYUCARD ORGANIZING TEAM</div>
<div style="font-size:12px;line-height:18px;letter-spacing:3px;color:${GOLD};font-weight:700;">BUY • SELL • TRADE • MEET</div>
</td></tr>
<tr><td align="center" style="padding:10px 24px 22px;font-size:12px;line-height:18px;color:#8a8a8a;">อีเมลฉบับนี้ส่งโดยระบบอัตโนมัติ</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`

  const lines = [
    `${M7.title} · ${M7.theme}`,
    M7.kind,
    '',
    'ยืนยันการจองบูธเรียบร้อยแล้ว',
    `ขอบคุณที่ร่วมเป็นส่วนหนึ่งของงาน ${M7.title} ทีมงานได้รับการชำระเงินและยืนยันการจองบูธของท่านเรียบร้อยแล้ว`,
    '',
    `หมายเลขการจอง: ${b.booking_no}`,
    '',
    'รายละเอียดการจอง',
    `ร้านค้า / แบรนด์: ${b.shop_name?.trim() || '-'}`,
    `ชื่อผู้จอง: ${b.customer_name}`,
    ...b.tables.map((t) => `บูธ ${t.code}${t.zone ? ` · โซน ${t.zone}` : ''}`),
    ...(showPower ? [`ค่าไฟฟ้า (ต่อร้าน): ${bahtM7(b.power_fee)}`] : []),
    `ยอดที่ชำระแล้ว: ${bahtM7(b.total_amount)}`,
    '',
    'รายละเอียดงาน',
    M7.dates,
    M7.venue,
    M7.hours,
    M7.tradeNight,
    '',
    `เข้าร่วมกลุ่ม ${M7.lineGroup}`,
    M7.lineUrl,
    'กรุณาตั้งชื่อในกลุ่มให้ตรงกับชื่อร้านค้าที่ลงทะเบียน',
    '',
    'กรุณาเก็บอีเมลฉบับนี้ไว้เป็นหลักฐาน และแสดงหมายเลขการจองแก่เจ้าหน้าที่ที่จุดลงทะเบียน Vendor',
    '',
    `แล้วพบกันที่ ${M7.title}!`,
    'MAYUCARD ORGANIZING TEAM',
  ]

  return { subject, html, text: lines.join('\n') }
}
