import { createFileRoute } from '@tanstack/react-router'
import { Slip2GoMonitor } from '@/features/slip2go-monitor'

export const Route = createFileRoute('/admin/_authenticated/slip2go/')({
  component: Slip2GoMonitor,
})
