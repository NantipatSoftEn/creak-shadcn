import { describe, expect, it } from 'vitest'
import { bahtM7, missingM7, renderMayucard7 } from './mayucard7.ts'
import type { EmailBooking } from './template.ts'

const QR = 'https://example.supabase.co/storage/v1/object/public/email-assets/mayucard7/line-vendors-qr.jpg'

const booking = (over: Partial<EmailBooking> = {}): EmailBooking => ({
  booking_no: 'MC261205-AB12C',
  customer_name: 'สมชาย ใจดี',
  shop_name: 'ร้าน <Card> & "Co"',
  total_amount: 3500,
  power_fee: 500,
  needs_power: true,
  event: null,
  tables: [
    { code: 'A01', zone: 'A', price: 1500 },
    { code: 'B07', zone: 'B', price: 1500 },
  ],
  ...over,
})

describe('renderMayucard7', () => {
  it('builds the subject', () => {
    expect(renderMayucard7(booking(), QR).subject).toBe(
      'ยืนยันการจองบูธสำเร็จ – MAYUCARD 7 – MC261205-AB12C'
    )
  })

  it('escapes the shop name', () => {
    const { html, text } = renderMayucard7(booking(), QR)
    expect(html).toContain('ร้าน &lt;Card&gt; &amp; &quot;Co&quot;')
    expect(html).not.toContain('<Card>')
    expect(text).toContain('ร้าน <Card> & "Co"')
  })

  it('lists every booth with its zone', () => {
    const { html, text } = renderMayucard7(booking(), QR)
    expect(html).toContain('<strong>A01</strong> · โซน A')
    expect(html).toContain('<strong>B07</strong> · โซน B')
    expect(text).toContain('บูธ A01 · โซน A')
    expect(text).toContain('บูธ B07 · โซน B')
  })

  it('shows the power row only when power is needed and charged', () => {
    const label = 'ค่าไฟฟ้า (ต่อร้าน)'
    expect(renderMayucard7(booking(), QR).html).toContain(label)
    expect(renderMayucard7(booking(), QR).html).toContain('500 บาท')
    expect(
      renderMayucard7(booking({ needs_power: false }), QR).html
    ).not.toContain(label)
    expect(renderMayucard7(booking({ power_fee: 0 }), QR).html).not.toContain(
      label
    )
    expect(renderMayucard7(booking({ power_fee: 0 }), QR).text).not.toContain(
      label
    )
  })

  it('includes the QR image and leaves no placeholders', () => {
    const { html, text } = renderMayucard7(booking(), QR)
    expect(html).toContain(`src="${QR}"`)
    expect(html).not.toContain('{{')
    expect(text).not.toContain('{{')
    expect(html).not.toContain('undefined')
  })
})

describe('bahtM7', () => {
  it('formats whole baht and satang', () => {
    expect(bahtM7(1400)).toBe('1,400 บาท')
    expect(bahtM7(1400.5)).toBe('1,400.50 บาท')
  })
})

describe('missingM7', () => {
  it('is empty for a complete booking', () => {
    expect(missingM7(booking())).toEqual([])
  })

  it('lists a missing shop and booths', () => {
    expect(missingM7(booking({ shop_name: null, tables: [] }))).toEqual([
      'ชื่อร้านค้า / แบรนด์',
      'หมายเลขบูธ',
    ])
    expect(missingM7(booking({ shop_name: '  ' }))).toEqual([
      'ชื่อร้านค้า / แบรนด์',
    ])
  })
})
