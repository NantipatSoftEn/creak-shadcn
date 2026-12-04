import { createFileRoute } from '@tanstack/react-router'
import { EventPicker } from '@/features/booking/event-picker'

// Customer booking page (public, no login).
export const Route = createFileRoute('/')({
  component: EventPicker,
})
