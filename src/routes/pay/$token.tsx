import { createFileRoute } from '@tanstack/react-router'
import { PayPage } from '@/features/pay'

export const Route = createFileRoute('/pay/$token')({
  component: PayPage,
})
