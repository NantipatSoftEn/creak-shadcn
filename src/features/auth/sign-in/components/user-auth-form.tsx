import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { signInWithGoogle } from '../../admin-auth'
import { GoogleIcon } from '../../google-icon'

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
