import { Link } from '@tanstack/react-router'
import { LayoutDashboard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeSwitch } from '@/components/theme-switch'
import { useIsAdmin } from '@/features/auth/admin-auth'

/** Header of the public booking pages. Admins also get a link to the back office. */
export function BookingHeader() {
  return (
    <header className='sticky top-0 z-30 border-b bg-background/80 backdrop-blur'>
      <div className='mx-auto flex h-14 max-w-7xl items-center justify-between px-4'>
        <Link to='/' className='text-lg font-extrabold tracking-tight'>
          MAYU<span className='text-primary/60'>CARD</span>
        </Link>
        <div className='flex items-center gap-2'>
          <BackOfficeLink />
          <ThemeSwitch />
        </div>
      </div>
    </header>
  )
}

function BackOfficeLink() {
  const { isAdmin } = useIsAdmin()
  if (!isAdmin) return null
  return (
    <Button asChild variant='outline' size='sm'>
      <Link to='/admin'>
        <LayoutDashboard />
        หลังบ้าน
      </Link>
    </Button>
  )
}
