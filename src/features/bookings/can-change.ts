import type { BookingStatus } from '@/features/events/data/types'

/** Bookings that still hold tables, so they can be moved. */
export const canChangeTables = (s: BookingStatus) =>
  s === 'pending_payment' ||
  s === 'awaiting_review' ||
  s === 'partially_paid' ||
  s === 'confirmed'
