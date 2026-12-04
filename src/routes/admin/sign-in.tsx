import { z } from 'zod'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import {
  NOT_ADMIN_ERROR,
  isAdminQuery,
  safeAdminPath,
} from '@/features/auth/admin-auth'
import { SignIn } from '@/features/auth/sign-in'

const searchSchema = z.object({
  redirect: z.string().optional(),
  error: z.string().optional(),
})

export const Route = createFileRoute('/admin/sign-in')({
  validateSearch: searchSchema,
  // Already signed in: admins go straight in, anyone else is signed out with a message.
  beforeLoad: async ({ search, context }) => {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return
    let isAdmin: boolean
    try {
      isAdmin = await context.queryClient.fetchQuery(
        isAdminQuery(data.session.user.id)
      )
    } catch {
      return // could not check right now: just show the sign-in page
    }
    if (isAdmin) throw redirect({ href: safeAdminPath(search.redirect) })
    await supabase.auth.signOut()
    context.queryClient.clear()
    if (search.error !== NOT_ADMIN_ERROR)
      throw redirect({
        to: '/admin/sign-in',
        search: { error: NOT_ADMIN_ERROR },
      })
  },
  component: SignIn,
})
