import { ShieldAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { NOT_ADMIN_MESSAGE, useIsAdmin } from '@/features/auth/admin-auth'

/** Shows children only to admins (the /admin layout already checks; this is a fallback). */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { isAdmin, isLoading, error } = useIsAdmin()

  if (isLoading) return <Skeleton className='h-40 w-full' />

  if (error || !isAdmin) {
    return (
      <Alert>
        <ShieldAlert />
        <AlertTitle>{NOT_ADMIN_MESSAGE}</AlertTitle>
        {error && (
          <AlertDescription className='text-destructive'>
            {error.message}
          </AlertDescription>
        )}
      </Alert>
    )
  }
  return <>{children}</>
}
