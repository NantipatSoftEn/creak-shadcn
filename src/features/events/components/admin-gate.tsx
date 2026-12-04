import { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { useIsAdmin } from '../data/api'

/** Shows children only to users listed in public.admins. */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { data: isAdmin, isLoading, error } = useIsAdmin()

  if (isLoading) return <Skeleton className='h-40 w-full' />

  if (error || !isAdmin) {
    return <NotAdmin message={error?.message} />
  }
  return <>{children}</>
}

function NotAdmin({ message }: { message?: string }) {
  return (
    <Alert>
      <ShieldAlert />
      <AlertTitle>บัญชีนี้ยังไม่ใช่แอดมิน</AlertTitle>
      <AlertDescription>
        <p>
          ให้เพิ่ม user id ของบัญชีนี้ลงในตาราง <code>admins</code> ใน Supabase
          (SQL Editor) แล้วรีเฟรชหน้านี้
        </p>
        <UserIdHint />
        {message && <p className='text-destructive'>{message}</p>}
      </AlertDescription>
    </Alert>
  )
}

function UserIdHint() {
  const user = useSessionUserId()
  return (
    <pre className='mt-2 overflow-x-auto rounded-md bg-muted p-2 text-xs'>
      {`insert into public.admins (user_id) values ('${user ?? '<user id>'}');`}
    </pre>
  )
}

function useSessionUserId() {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setId(data.user?.id ?? null))
  }, [])
  return id
}
