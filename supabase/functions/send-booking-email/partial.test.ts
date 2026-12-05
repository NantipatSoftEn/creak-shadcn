import { describe, expect, it } from 'vitest'
import { type PartialEmail, partialFigures, renderPartial } from './partial.ts'

const mail = (over: Partial<PartialEmail> = {}): PartialEmail => ({
  booking_no: 'MC261206-AB12C',
  customer_name: 'สมชาย <ใจดี>',
  shop_name: 'ร้านการ์ด',
  total_amount: 2500,
  paid_amount: 1250,
  just_paid: 1250,
  min_percent: 50,
  hold_until: null,
  due_at: '2026-12-15T10:00:00Z',
  event_name: 'MAYUCARD7',
  pay_url: 'https://book.example.test/pay/abc',
  ...over,
})

describe('renderPartial', () => {
  it('shows paid, remaining, due date and the pay link', () => {
    const r = renderPartial(mail())
    expect(r.subject).toBe('รับชำระบางส่วนแล้ว MC261206-AB12C – MAYUCARD7')
    expect(r.text).toContain('ชำระแล้วทั้งหมด: 1,250 บาท')
    expect(r.text).toContain('คงเหลือ: 1,250 บาท')
    expect(r.text).toContain('ภายใน 15 ธันวาคม')
    expect(r.text).toContain('https://book.example.test/pay/abc')
    expect(r.html).toContain('href="https://book.example.test/pay/abc"')
    expect(r.text).toContain('ชำระถึงยอดขั้นต่ำแล้ว')
  })

  it('tells how much is missing to the minimum and until when the tables are held', () => {
    const r = renderPartial(
      mail({ paid_amount: 1000, just_paid: 1000, hold_until: '2026-12-06T10:30:00Z' })
    )
    expect(r.text).toContain('ยังขาดอีก 250 บาท ถึงยอดขั้นต่ำ 1,250 บาท')
    expect(r.text).toContain('17:30')
  })

  it('escapes customer data in html', () => {
    expect(renderPartial(mail()).html).toContain('สมชาย &lt;ใจดี&gt;')
  })

  it('leaves the link out when the site URL is unknown', () => {
    const r = renderPartial(mail({ pay_url: null }))
    expect(r.html).not.toContain('/pay/')
  })
})

it('partialFigures uses the total as minimum without installments', () => {
  expect(partialFigures(mail({ min_percent: null, paid_amount: 1000 }))).toEqual({
    paid: 1000,
    remaining: 1500,
    minAmount: 2500,
    shortOfMin: 1500,
  })
})
