import { createFileRoute } from '@tanstack/react-router'
import { Events } from '@/features/events'

export const Route = createFileRoute('/admin/_authenticated/events/')({
  component: Events,
})
