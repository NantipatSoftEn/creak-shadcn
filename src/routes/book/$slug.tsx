import { createFileRoute } from '@tanstack/react-router'
import { BookTables } from '@/features/booking'

export const Route = createFileRoute('/book/$slug')({
  component: BookTables,
})
