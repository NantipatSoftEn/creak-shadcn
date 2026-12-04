import { useEffect, useState } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, unwrap } from '@/lib/supabase'

/** Message shown on the sign-in page when a Google account is not in public.admins. */
export const NOT_ADMIN_ERROR = 'not-admin'
export const NOT_ADMIN_MESSAGE = 'บัญชีนี้ไม่มีสิทธิ์เข้าหลังบ้าน'

/** rpc is_admin() for the signed-in user (keyed by user id so accounts never share a result). */
export const isAdminQuery = (userId: string) =>
  queryOptions({
    queryKey: ['is-admin', userId],
    queryFn: async () => unwrap(await supabase.rpc('is_admin')) as boolean,
    staleTime: 60_000,
    // a failed check (e.g. token being refreshed) must not stick: try again
    retry: 2,
    retryOnMount: true,
  })

/** Only allow redirects back into the back office, never to another origin. */
export function safeAdminPath(target?: string) {
  if (!target) return '/admin'
  try {
    const url = new URL(target, window.location.origin)
    if (url.origin !== window.location.origin) return '/admin'
    const path = url.pathname + url.search + url.hash
    return path.startsWith('/admin') && !path.startsWith('/admin/sign-in')
      ? path
      : '/admin'
  } catch {
    return '/admin'
  }
}

export function signInWithGoogle(redirect?: string) {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${safeAdminPath(redirect)}`,
      // let someone signed in as a customer pick their admin account instead
      queryParams: { prompt: 'select_account' },
    },
  })
}

/**
 * Customer sign-in on the booking pages: back to the page they were on.
 * The session is kept in localStorage (persistSession), so it survives refreshes and new visits.
 */
export function signInCustomerWithGoogle() {
  const { origin, pathname, search } = window.location
  const back = pathname.startsWith('/admin') ? '/' : pathname + search
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}${back}`,
      queryParams: { prompt: 'select_account' },
    },
  })
}

/** The current Supabase session, kept live with onAuthStateChange. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      setReady(true)
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])
  return { session, user: session?.user ?? null, ready }
}

/** Is the signed-in user an admin? false (without a request) when nobody is signed in. */
export function useIsAdmin() {
  const { user, ready } = useSession()
  const query = useQuery({
    ...isAdminQuery(user?.id ?? ''),
    enabled: !!user,
  })
  return {
    user,
    isAdmin: !!user && query.data === true,
    isLoading: !ready || (!!user && query.isLoading),
    error: query.error,
  }
}

/** Display name / avatar from the Google identity. */
export function profileOf(user: User | null) {
  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>
  const email = user?.email ?? ''
  return {
    name: meta.full_name ?? meta.name ?? (email.split('@')[0] || 'Admin'),
    email,
    avatar: meta.avatar_url ?? meta.picture ?? '',
  }
}
