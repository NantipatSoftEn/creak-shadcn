import { cn } from '@/lib/utils'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { AdminGate } from './admin-gate'

type AdminPageProps = {
  title: React.ReactNode
  desc?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  fluid?: boolean
  className?: string
}

/** Standard MAYUCARD admin page: header bar, title row and content. */
export function AdminPage({
  title,
  desc,
  actions,
  children,
  fluid,
  className,
}: AdminPageProps) {
  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>
      <Main
        fluid={fluid}
        className={cn('flex flex-1 flex-col gap-4 sm:gap-6', className)}
      >
        <div className='flex flex-wrap items-end justify-between gap-2'>
          <div className='min-w-0'>
            <h2 className='text-2xl font-bold tracking-tight'>{title}</h2>
            {desc && <p className='text-muted-foreground'>{desc}</p>}
          </div>
          {actions && (
            <div className='flex flex-wrap items-center gap-2'>{actions}</div>
          )}
        </div>
        <AdminGate>{children}</AdminGate>
      </Main>
    </>
  )
}
