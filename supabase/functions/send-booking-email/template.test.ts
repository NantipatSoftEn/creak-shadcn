import { describe, expect, it } from 'vitest'
import {
  type EmailBooking,
  eventDateText,
  renderConfirmation,
} from './template.ts'

const booking = (over: Partial<EmailBooking> = {}): EmailBooking => ({
  booking_no: 'MC261205-AB12C',
  customer_name: 'สมชาย ใจดี',
  shop_name: 'ร้านการ์ด <b>X</b>',
  total_amount: 3500,
  power_fee: 500,
  needs_power: true,
  event: {
    name: 'MAYUCARD7',
    venue: 'ไบเทค บางนา',
    // 10:00–18:00 Bangkok time
    starts_at: '2026-12-19T03:00:00Z',
    ends_at: '2026-12-19T11:00:00Z',
    contact_email: 'help@example.com',
    contact_line: '@mayucard',
  },
  tables: [
    { code: 'A01', zone: 'A', price: 1500 },
    { code: 'A02', zone: null, price: 1500 },
  ],
  ...over,
})

describe('renderConfirmation', () => {
  it('builds the Thai subject', () => {
    expect(renderConfirmation(booking()).subject).toBe(
      'ยืนยันการจอง MC261205-AB12C – MAYUCARD7'
    )
  })

  it('includes booking details and escapes user text', () => {
    const { html, text } = renderConfirmation(booking())
    expect(html).toContain('MAYUCARD')
    expect(html).toContain('MC261205-AB12C')
    expect(html).toContain('ไบเทค บางนา')
    expect(html).toContain('ร้านการ์ด &lt;b&gt;X&lt;/b&gt;')
    expect(html).not.toContain('<b>X</b>')
    expect(html).toContain('A01')
    expect(html).toContain('ค่าไฟฟ้า')
    expect(html).toContain('3,500 บาท')
    expect(html).toContain('https://line.me/R/ti/p/%40mayucard')
    expect(html).toContain('mailto:help@example.com')
    expect(text).toContain('โต๊ะ A01 (โซน A): 1,500 บาท')
    expect(text).toContain('ยอดที่ชำระแล้ว: 3,500 บาท')
  })

  it('leaves out power fee and contact block when not set', () => {
    const b = booking({ needs_power: false })
    b.event!.contact_email = null
    b.event!.contact_line = null
    const { html, text } = renderConfirmation(b)
    expect(html).not.toContain('ค่าไฟฟ้า')
    expect(html).not.toContain('ติดต่อผู้จัดงาน')
    expect(text).not.toContain('ติดต่อผู้จัดงาน')
  })
})

describe('eventDateText', () => {
  it('formats a same-day event in Bangkok time', () => {
    const s = eventDateText('2026-12-19T03:00:00Z', '2026-12-19T11:00:00Z')!
    expect(s).toContain('ธันวาคม')
    expect(s).toContain('2569')
    expect(s).toContain('10:00–18:00 น.')
  })

  it('returns null without a start', () => {
    expect(eventDateText(null, null)).toBeNull()
  })
})
