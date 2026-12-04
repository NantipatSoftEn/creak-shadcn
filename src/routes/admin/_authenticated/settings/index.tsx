import { createFileRoute } from '@tanstack/react-router'
import { SettingsProfile } from '@/features/settings/profile'

export const Route = createFileRoute('/admin/_authenticated/settings/')({
  component: SettingsProfile,
})
