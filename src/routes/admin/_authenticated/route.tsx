import { createFileRoute, redirect } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { NOT_ADMIN_ERROR, isAdminQuery } from '@/features/auth/admin-auth'

export const Route = createFileRoute('/admin/_authenticated')({
  beforeLoad: async ({ location, context }) => {
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      throw redirect({
        to: '/admin/sign-in',
        search: { redirect: location.href },
      })
    }
    const isAdmin = await context.queryClient.fetchQuery(
      isAdminQuery(data.session.user.id)
    )
    if (!isAdmin) {
      // keep the session: a customer signed in on the booking page stays signed in there
      throw redirect({
        to: '/admin/sign-in',
        search: { error: NOT_ADMIN_ERROR },
      })
    }
  },
  component: AuthenticatedLayout,
})
