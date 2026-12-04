import type { PaymentSlip } from '@/features/events/data/types'

/** The slip was confirmed by the Slip2Go check, with no admin pressing approve. */
export const approvedBySlip2Go = (slip: PaymentSlip | undefined) =>
  !!slip &&
  slip.status === 'approved' &&
  slip.verify_status === 'passed' &&
  slip.reviewed_by == null

export const SLIP2GO_LABEL = 'ยืนยันโดย Slip2Go'
