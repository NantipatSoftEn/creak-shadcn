import { createFileRoute } from '@tanstack/react-router'
import { EventPicker } from '@/features/booking/event-picker'

export const Route = createFileRoute('/book/')({
  component: EventPicker,
})
