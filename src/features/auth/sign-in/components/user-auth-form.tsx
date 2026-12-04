import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { signInWithGoogle } from '../../admin-auth'

interface UserAuthFormProps {
  className?: string
  redirectTo?: string
}

/** Back-office sign-in: Google only. Admin rights are checked after the redirect back. */
export function UserAuthForm({ className, redirectTo }: UserAuthFormProps) {
  const [isLoading, setIsLoading] = useState(false)

  async function onGoogle() {
    setIsLoading(true)
    const { error } = await signInWithGoogle(redirectTo)
    if (error) {
      setIsLoading(false)
      toast.error(error.message || 'เข้าสู่ระบบไม่สำเร็จ')
    }
    // on success the browser leaves for Google
  }

  return (
    <Button
      type='button'
      variant='outline'
      size='lg'
      className={cn('w-full', className)}
      disabled={isLoading}
      onClick={onGoogle}
    >
      {isLoading ? (
        <Loader2 className='animate-spin' />
      ) : (
        <GoogleIcon className='size-4' />
      )}
      เข้าสู่ระบบด้วย Google
    </Button>
  )
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
      <path
        fill='#4285F4'
        d='M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87z'
      />
      <path
        fill='#34A853'
        d='M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24z'
      />
      <path
        fill='#FBBC05'
        d='M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l3.99-3.09z'
      />
      <path
        fill='#EA4335'
        d='M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l3.99 3.09C6.22 6.86 8.87 4.75 12 4.75z'
      />
    </svg>
  )
}
