import { describe, expect, it } from 'vitest'
import {
  isOverdue,
  type LedgerEntry,
  minAmountOf,
  nextStatus,
  paidFromLedger,
  payLink,
  plannedAmount,
  refundDue,
  summarize,
} from './payment'

const base = {
  current: 'pending_payment' as const,
  total: 2500,
  minPercent: 50,
  secured: false,
  reviewOverpaid: true,
}

describe('minAmountOf', () => {
  it('is the total when the event has no installments', () => {
    expect(minAmountOf(2500, null)).toBe(2500)
  })
  it('rounds the percentage up to whole baht', () => {
    expect(minAmountOf(2500, 50)).toBe(1250)
    expect(minAmountOf(999, 33)).toBe(330)
    expect(minAmountOf(3000, 100)).toBe(3000)
  })
})

describe('nextStatus', () => {
  it('stays pending (hold restarts in the database) below the minimum', () => {
    expect(nextStatus({ ...base, paid: 1000 })).toBe('pending_payment')
    expect(
      nextStatus({ ...base, current: 'awaiting_review', paid: 1000 })
    ).toBe('pending_payment')
  })
  it('is partially paid from the minimum up', () => {
    expect(nextStatus({ ...base, paid: 1250 })).toBe('partially_paid')
    expect(nextStatus({ ...base, paid: 2499 })).toBe('partially_paid')
  })
  it('is confirmed once the total is reached', () => {
    expect(nextStatus({ ...base, paid: 2500 })).toBe('confirmed')
    expect(nextStatus({ ...base, current: 'partially_paid', paid: 2500 })).toBe(
      'confirmed'
    )
  })
  it('sends an overpaid Slip2Go slip to admin review', () => {
    expect(nextStatus({ ...base, paid: 3000 })).toBe('awaiting_review')
    expect(nextStatus({ ...base, current: 'partially_paid', paid: 2600 })).toBe(
      'awaiting_review'
    )
  })
  it('confirms an overpayment an admin entered', () => {
    expect(nextStatus({ ...base, paid: 3000, reviewOverpaid: false })).toBe(
      'confirmed'
    )
  })
  it('leaves a confirmed booking confirmed when more money arrives', () => {
    expect(nextStatus({ ...base, current: 'confirmed', paid: 3000 })).toBe(
      'confirmed'
    )
  })
  it('never drops a secured booking below partially paid (e.g. tables changed)', () => {
    // confirmed at 2500, tables changed to 6000: 2500 is below 50% of 6000
    expect(
      nextStatus({
        ...base,
        current: 'confirmed',
        total: 6000,
        paid: 2500,
        secured: true,
        reviewOverpaid: false,
      })
    ).toBe('partially_paid')
    expect(
      nextStatus({
        ...base,
        current: 'awaiting_review',
        paid: 100,
        secured: true,
      })
    ).toBe('partially_paid')
  })
  it('treats a booking with no money as unchanged', () => {
    expect(nextStatus({ ...base, paid: 0 })).toBe('pending_payment')
    expect(nextStatus({ ...base, current: 'awaiting_review', paid: 0 })).toBe(
      'awaiting_review'
    )
  })
  it('keeps the exact-amount rule for events without installments', () => {
    const noInst = { ...base, minPercent: null }
    expect(nextStatus({ ...noInst, paid: 1250 })).toBe('pending_payment')
    expect(nextStatus({ ...noInst, paid: 2500 })).toBe('confirmed')
  })
  it('does not touch cancelled or expired bookings', () => {
    expect(nextStatus({ ...base, current: 'cancelled', paid: 2500 })).toBe(
      'cancelled'
    )
    expect(nextStatus({ ...base, current: 'expired', paid: 500 })).toBe(
      'expired'
    )
  })
})

describe('paidFromLedger', () => {
  const e = (
    id: string,
    kind: LedgerEntry['kind'],
    amount: number,
    voids_id: string | null = null
  ): LedgerEntry => ({ id, kind, amount, voids_id })

  it('adds slips and cash, subtracts refunds', () => {
    expect(
      paidFromLedger([
        e('a', 'slip', 1250),
        e('b', 'cash', 500),
        e('c', 'refund', 200),
      ])
    ).toBe(1550)
  })
  it('ignores voided entries and the void rows themselves', () => {
    expect(
      paidFromLedger([
        e('a', 'slip', 1250),
        e('b', 'cash', 5000),
        e('v', 'void', 5000, 'b'),
      ])
    ).toBe(1250)
    // voiding a refund gives the money back to the paid total
    expect(
      paidFromLedger([
        e('a', 'slip', 1000),
        e('r', 'refund', 300),
        e('v', 'void', 300, 'r'),
      ])
    ).toBe(1000)
  })
  it('handles amounts with satang coming back as strings from numeric columns', () => {
    expect(
      paidFromLedger([
        {
          id: 'a',
          kind: 'slip',
          amount: '1250.50' as unknown as number,
          voids_id: null,
        },
      ])
    ).toBe(1250.5)
  })
})

describe('summarize', () => {
  it('works out remaining and how far from the minimum', () => {
    expect(summarize(2500, 1000, 50)).toEqual({
      total: 2500,
      paid: 1000,
      remaining: 1500,
      minAmount: 1250,
      minPercent: 50,
      shortOfMin: 250,
      overpaid: 0,
    })
  })
  it('reports an overpayment', () => {
    const s = summarize(2500, 3000, 50)
    expect(s.remaining).toBe(0)
    expect(s.overpaid).toBe(500)
    expect(s.shortOfMin).toBe(0)
  })
})

describe('refundDue', () => {
  it('is everything paid on a cancelled or expired booking', () => {
    expect(refundDue('cancelled', 1250, 2500)).toBe(1250)
    expect(refundDue('expired', 300, 2500)).toBe(300)
  })
  it('is the excess on an active booking', () => {
    expect(refundDue('confirmed', 3000, 2500)).toBe(500)
    expect(refundDue('partially_paid', 1250, 2500)).toBe(0)
  })
})

describe('isOverdue', () => {
  const now = new Date('2026-12-10T00:00:00Z')
  it('is true past the due date while not fully paid', () => {
    expect(
      isOverdue('2026-12-09T00:00:00Z', 'partially_paid', 1250, 2500, now)
    ).toBe(true)
  })
  it('is false before the due date, when paid, or with no due date', () => {
    expect(
      isOverdue('2026-12-11T00:00:00Z', 'partially_paid', 1250, 2500, now)
    ).toBe(false)
    expect(
      isOverdue('2026-12-09T00:00:00Z', 'confirmed', 2500, 2500, now)
    ).toBe(false)
    expect(isOverdue(null, 'partially_paid', 1250, 2500, now)).toBe(false)
    expect(
      isOverdue('2026-12-09T00:00:00Z', 'cancelled', 1250, 2500, now)
    ).toBe(false)
  })
})

describe('plannedAmount', () => {
  const s = summarize(2500, 0, 50)
  it('full means everything still owed', () => {
    expect(plannedAmount('full', '', s)).toEqual({
      amount: 2500,
      error: null,
      belowMin: false,
    })
    expect(plannedAmount('full', '', summarize(2500, 1250, 50)).amount).toBe(
      1250
    )
  })
  it('partial needs a positive amount no larger than owed', () => {
    expect(plannedAmount('partial', '', s).error).toBeTruthy()
    expect(plannedAmount('partial', '-5', s).error).toBeTruthy()
    expect(plannedAmount('partial', '3000', s).error).toContain('ยอดเกิน')
    expect(plannedAmount('partial', '1,250', s)).toEqual({
      amount: 1250,
      error: null,
      belowMin: false,
    })
  })
  it('flags an amount below the minimum without refusing it', () => {
    expect(plannedAmount('partial', '1000', s)).toEqual({
      amount: 1000,
      error: null,
      belowMin: true,
    })
  })
})

it('payLink builds the pay page URL', () => {
  expect(payLink('https://x.test/', 'abc')).toBe('https://x.test/pay/abc')
})
