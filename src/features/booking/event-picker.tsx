import { format } from 'date-fns'
import { Link, Navigate } from '@tanstack/react-router'
import { th } from 'date-fns/locale'
import { Skeleton } from '@/components/ui/skeleton'
import { useOpenEvents } from './api'
import { BookingHeader } from './components/booking-header'

/** / and /book: jump straight to the only open event, or list them. */
export function EventPicker() {
  const { data: events, isLoading } = useOpenEvents()
  if (isLoading) return <Skeleton className='m-8 h-40' />
  const open = events?.filter((e) => e.status === 'open') ?? []
  if (open.length === 1)
    return <Navigate to='/book/$slug' params={{ slug: open[0].slug }} replace />
  return (
    <div className='min-h-svh bg-background'>
      <BookingHeader />
      <main className='mx-auto grid max-w-2xl gap-4 px-4 py-12'>
        <h1 className='text-3xl font-extrabold'>เลือกงานที่จะจองโต๊ะ</h1>
        {events?.length === 0 && (
          <p className='text-muted-foreground'>ตอนนี้ยังไม่มีงานที่เปิดจอง</p>
        )}
        {events?.map((e) => (
          <Link
            key={e.id}
            to='/book/$slug'
            params={{ slug: e.slug }}
            className='rounded-xl border p-5 transition hover:bg-muted/50'
          >
            <div className='text-xl font-bold'>{e.name}</div>
            <div className='text-sm text-muted-foreground'>
              {e.starts_at &&
                format(new Date(e.starts_at), 'd MMMM yyyy', { locale: th })}
              {e.venue && ` · ${e.venue}`}
              {e.status !== 'open' && ' · ปิดจองแล้ว'}
            </div>
          </Link>
        ))}
      </main>
    </div>
  )
}
