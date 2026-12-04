import { createFileRoute } from '@tanstack/react-router'
import { Overview } from '@/features/overview'

export const Route = createFileRoute('/admin/_authenticated/')({
  component: Overview,
})
