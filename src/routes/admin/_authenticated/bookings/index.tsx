import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Bookings } from '@/features/bookings'

const searchSchema = z.object({
  status: z
    .enum([
      'pending_payment',
      'awaiting_review',
      'partially_paid',
      'confirmed',
      'rejected',
      'cancelled',
      'expired',
      'all',
    ])
    .optional()
    .catch(undefined),
  event: z.string().optional().catch(undefined),
  /** extra filters on money: overdue, owes a refund, stranded */
  flag: z.enum(['overdue', 'refund', 'stranded']).optional().catch(undefined),
})

export const Route = createFileRoute('/admin/_authenticated/bookings/')({
  validateSearch: searchSchema,
  component: Bookings,
})
