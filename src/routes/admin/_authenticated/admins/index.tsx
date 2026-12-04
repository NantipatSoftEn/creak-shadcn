import { createFileRoute } from '@tanstack/react-router'
import { Admins } from '@/features/admins'

export const Route = createFileRoute('/admin/_authenticated/admins/')({
  component: Admins,
})
