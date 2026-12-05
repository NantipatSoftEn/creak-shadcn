import { createFileRoute } from '@tanstack/react-router'
import { PayLookup } from '@/features/pay'

export const Route = createFileRoute('/pay/')({
  component: PayLookup,
})
