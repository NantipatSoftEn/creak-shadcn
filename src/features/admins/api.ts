import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '@/lib/supabase'

export type AdminRow = {
  email: string
  added_by: string | null
  created_at: string
}

const qk = {
  admins: ['admins'] as const,
  me: ['admins', 'me'] as const,
}

export function useAdmins() {
  return useQuery({
    queryKey: qk.admins,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('admins')
          .select('email, added_by, created_at')
          .order('created_at', { ascending: true })
      ) as AdminRow[],
  })
}

/** Email of the signed-in admin (rpc current_admin_email). */
export function useMyAdminEmail() {
  return useQuery({
    queryKey: qk.me,
    queryFn: async () =>
      unwrap(await supabase.rpc('current_admin_email')) as string | null,
    staleTime: 5 * 60_000,
  })
}

// Errors from the RPCs (Thai messages raised in SQL) are toasted by the
// QueryClient's default mutation onError.

export function useAddAdmin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) =>
      unwrap(
        await supabase.rpc('add_admin', { p_email: email.trim().toLowerCase() })
      ) as AdminRow,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.admins }),
  })
}

export function useRemoveAdmin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) => {
      unwrap(await supabase.rpc('remove_admin', { p_email: email }))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.admins }),
  })
}
