import { createFileRoute } from '@tanstack/react-router'
import { EmailTest } from '@/features/email-test'

export const Route = createFileRoute('/admin/_authenticated/email/')({
  component: EmailTest,
})
