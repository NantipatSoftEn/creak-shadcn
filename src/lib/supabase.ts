import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

if (!url || !key) {
  // eslint-disable-next-line no-console
  console.error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.'
  )
}

export const supabase = createClient(url ?? 'http://localhost', key ?? 'x', {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** Throw the Supabase error so React Query sees it. */
export function unwrap<T>(res: { data: T; error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message)
  return res.data
}
