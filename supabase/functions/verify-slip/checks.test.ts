import { describe, expect, it } from 'vitest'
import { type Expected, judge, mockResult, type Slip2GoResult } from './checks.ts'

const want = (over: Partial<Expected> = {}): Expected => ({
  amount: 2500,
  accountNo: '123-4-56789-0',
  accountName: 'บจก. มายูการ์ด',
  notBefore: '2026-12-01T00:00:00Z',
  ...over,
})

const slip = (amount: number): Slip2GoResult => ({
  code: '200000',
  data: {
    transRef: 'T1',
    dateTime: '2026-12-02T00:00:00Z',
    amount,
    receiver: { account: { name: 'มายูการ์ด', bank: { account: 'xxx-x-x6789-x' } } },
  },
})

describe('judge amount rules', () => {
  it('exact (no installments): the slip must match what is owed', () => {
    expect(judge(slip(2500), want(), false).status).toBe('passed')
    const r = judge(slip(1250), want(), false)
    expect(r.status).toBe('failed')
    expect(r.message).toContain('ไม่ตรงกับยอดที่ต้องชำระ')
  })

  it('exact: a second payment must match the remaining amount', () => {
    expect(judge(slip(1250), want({ amount: 1250 }), false).status).toBe('passed')
  })

  it('any (installments): any positive amount passes, even more than owed', () => {
    expect(judge(slip(1000), want({ amountRule: 'any' }), false)).toEqual({
      status: 'passed',
      message: 'สลิปถูกต้อง นับยอด 1000 บาท',
    })
    expect(judge(slip(9999), want({ amountRule: 'any' }), false).status).toBe(
      'passed'
    )
  })

  it('any: fake, reused, wrong receiver and unreadable slips still fail', () => {
    const any = want({ amountRule: 'any' })
    expect(judge({ code: '200500' }, any, false).status).toBe('failed')
    expect(judge(slip(1000), any, true).status).toBe('failed')
    expect(
      judge(slip(1000), want({ amountRule: 'any', accountNo: '999-9-99999-9' }), false)
        .status
    ).toBe('failed')
    expect(judge({ code: '400001' }, any, false).status).toBe('failed')
    expect(judge(slip(0), any, false).status).toBe('failed')
  })
})

it('mock pass uses the expected amount', () => {
  const r = mockResult('pass', want({ amount: 700, amountRule: 'any' }), 'S1')
  expect(r.data?.amount).toBe(700)
  expect(judge(r, want({ amountRule: 'any' }), false).status).toBe('passed')
})
