import { useState } from 'react'
import { Loader2, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  profileOf,
  signInCustomerWithGoogle,
  useSession,
} from '@/features/auth/admin-auth'
import { GoogleIcon } from '@/features/auth/google-icon'

/** Optional Google sign-in for customers. Booking works without it. */
export function CustomerAccount() {
  const { user, ready } = useSession()
  const [busy, setBusy] = useState(false)

  if (!ready) return null

  if (!user) {
    const onSignIn = async () => {
      setBusy(true)
      const { error } = await signInCustomerWithGoogle()
      if (error) {
        setBusy(false)
        toast.error(error.message || 'เข้าสู่ระบบไม่สำเร็จ')
      }
      // on success the browser leaves for Google
    }
    return (
      <Button variant='outline' size='sm' disabled={busy} onClick={onSignIn}>
        {busy ? <Loader2 className='animate-spin' /> : <GoogleIcon />}
        <span className='max-sm:hidden'>เข้าสู่ระบบ</span>
        <span className='sm:hidden'>Login</span>
      </Button>
    )
  }

  const { name, email, avatar } = profileOf(user)
  const initial = name.trim().charAt(0).toUpperCase() || '?'
  const onSignOut = async () => {
    await supabase.auth.signOut()
    toast.success('ออกจากระบบแล้ว')
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          className='relative h-8 w-8 rounded-full'
          aria-label='บัญชีของฉัน'
        >
          <Avatar className='h-8 w-8'>
            <AvatarImage src={avatar} alt={name} />
            <AvatarFallback>{initial}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-56' align='end'>
        <DropdownMenuLabel className='font-normal'>
          <div className='flex flex-col gap-1.5'>
            <p className='text-sm leading-none font-medium'>{name}</p>
            <p className='text-xs leading-none text-muted-foreground'>
              {email}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant='destructive' onClick={onSignOut}>
          <LogOut />
          ออกจากระบบ
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
