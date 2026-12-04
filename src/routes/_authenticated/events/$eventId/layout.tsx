import { createFileRoute } from '@tanstack/react-router'
import { LayoutEditor } from '@/features/events/layout'

export const Route = createFileRoute('/_authenticated/events/$eventId/layout')({
  component: LayoutEditor,
})
