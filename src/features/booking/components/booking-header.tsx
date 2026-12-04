import { Link } from '@tanstack/react-router'
import { LayoutDashboard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppVersion } from '@/components/app-version'
import { ThemeSwitch } from '@/components/theme-switch'
import { CustomerAccount } from './customer-account'

/** Customer Google sign-in button is hidden for now; set to true to bring it back. */
const SHOW_CUSTOMER_LOGIN = false

/** Header of the public booking pages, with a link to the back office for everyone. */
export function BookingHeader() {
  return (
    <header className='sticky top-0 z-30 border-b bg-background/80 backdrop-blur'>
      <div className='mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4'>
        <div className='flex items-center gap-3'>
          <Link to='/' className='text-lg font-extrabold tracking-tight'>
            MAYU<span className='text-primary/60'>CARD</span>
          </Link>
          <Button asChild variant='outline' size='sm'>
            <Link to='/admin' aria-label='ไปหน้าหลังบ้าน'>
              <LayoutDashboard />
              หลังบ้าน
            </Link>
          </Button>
        </div>
        <div className='flex items-center gap-2'>
          <AppVersion className='max-sm:hidden' />
          <ThemeSwitch />
          {SHOW_CUSTOMER_LOGIN && <CustomerAccount />}
        </div>
      </div>
    </header>
  )
}
