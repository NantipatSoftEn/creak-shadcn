import { isOverdue, refundDue, summarize } from '@/features/booking/payment'
import type { BookingWithDetails } from '@/features/events/data/types'

export type MoneyFlags = {
  paid: number
  remaining: number
  minAmount: number
  minPercent: number | null
  /** past the event's "pay in full by" date and not fully paid */
  overdue: boolean
  /** baht to give back: the excess, or everything on a cancelled / expired booking */
  refund: number
  /** money counted but the booking could not go on (hold ran out / bad slips) */
  stranded: boolean
}

export function moneyOf(b: BookingWithDetails, now = new Date()): MoneyFlags {
  const pct = b.event?.installment_min_percent ?? null
  const paid = Number(b.paid_amount ?? 0)
  const s = summarize(b.total_amount, paid, pct)
  return {
    paid: s.paid,
    remaining: s.remaining,
    minAmount: s.minAmount,
    minPercent: pct,
    overdue: isOverdue(
      b.event?.installment_due_at,
      b.status,
      paid,
      b.total_amount,
      now
    ),
    refund: refundDue(b.status, paid, b.total_amount),
    stranded: b.payment_flag === 'stranded',
  }
}

export type MoneyFilter = 'overdue' | 'refund' | 'stranded'

export const moneyFilterLabel: Record<MoneyFilter, string> = {
  overdue: 'เกินกำหนดชำระ',
  refund: 'ต้องคืนเงิน',
  stranded: 'มีเงินค้าง',
}

export function matchesMoneyFilter(m: MoneyFlags, f: MoneyFilter | undefined) {
  if (!f) return true
  if (f === 'overdue') return m.overdue
  if (f === 'refund') return m.refund > 0
  return m.stranded
}
