import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { EventDetail } from '@/features/events/detail'

const searchSchema = z.object({
  tab: z.enum(['zones', 'tables', 'plan']).optional().catch(undefined),
})

export const Route = createFileRoute('/admin/_authenticated/events/$eventId/')({
  validateSearch: searchSchema,
  component: EventDetail,
})
