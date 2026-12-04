import { Link } from '@tanstack/react-router'
import { ClipboardCheck, LayoutGrid, Plus, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { AdminPage } from '@/features/events/components/admin-page'
import { StatusBadge } from '@/features/events/components/status-badge'
import {
  useBookingsRealtime,
  useDashboardStats,
} from '@/features/events/data/api'
import { baht, eventStatusLabel } from '@/features/events/data/constants'

export function Overview() {
  const { data: stats = [], isLoading, error } = useDashboardStats()
  useBookingsRealtime()

  const sum = (
    k: 'total' | 'available' | 'held' | 'booked' | 'revenue' | 'awaitingReview'
  ) => stats.reduce((s, x) => s + x[k], 0)

  return (
    <AdminPage
      title='ภาพรวม'
      desc='สถานะโต๊ะและการจองของทุกงานที่ยังไม่เก็บถาวร'
      actions={
        <Button asChild>
          <Link to='/admin/events'>
            <Plus /> จัดการงาน
          </Link>
        </Button>
      }
    >
      {error && <p className='text-destructive'>{error.message}</p>}
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <Kpi
          title='รอตรวจสลิป'
          value={sum('awaitingReview')}
          icon={<ClipboardCheck className='size-4 text-muted-foreground' />}
          link={
            <Link
              to='/admin/bookings'
              search={{ status: 'awaiting_review' }}
              className='text-xs underline'
            >
              ไปตรวจ
            </Link>
          }
          loading={isLoading}
        />
        <Kpi
          title='โต๊ะว่าง'
          value={sum('available')}
          sub={`จาก ${sum('total')} โต๊ะ`}
          icon={<LayoutGrid className='size-4 text-muted-foreground' />}
          loading={isLoading}
        />
        <Kpi
          title='จองแล้ว / ล็อกรอชำระ'
          value={`${sum('booked')} / ${sum('held')}`}
          loading={isLoading}
        />
        <Kpi
          title='ยอดที่ยืนยันแล้ว'
          value={baht(sum('revenue'))}
          icon={<Wallet className='size-4 text-muted-foreground' />}
          loading={isLoading}
        />
      </div>

      <div className='grid gap-4 lg:grid-cols-2'>
        {stats.map((s) => {
          const pct = s.total ? Math.round((s.booked / s.total) * 100) : 0
          return (
            <Card key={s.event.id}>
              <CardHeader className='flex flex-row items-start justify-between'>
                <div>
                  <CardTitle>
                    <Link
                      to='/admin/events/$eventId'
                      params={{ eventId: s.event.id }}
                      className='hover:underline'
                    >
                      {s.event.name}
                    </Link>
                  </CardTitle>
                  <CardDescription>
                    ขายแล้ว {pct}% · ยืนยันแล้ว {baht(s.revenue)}
                  </CardDescription>
                </div>
                <StatusBadge
                  status={s.event.status}
                  label={eventStatusLabel[s.event.status]}
                />
              </CardHeader>
              <CardContent className='grid gap-3'>
                <div className='flex h-3 overflow-hidden rounded-full bg-muted'>
                  <div
                    className='bg-sky-500'
                    style={{
                      width: `${(s.booked / Math.max(1, s.total)) * 100}%`,
                    }}
                  />
                  <div
                    className='bg-amber-400'
                    style={{
                      width: `${(s.held / Math.max(1, s.total)) * 100}%`,
                    }}
                  />
                  <div
                    className='bg-zinc-400'
                    style={{
                      width: `${(s.blocked / Math.max(1, s.total)) * 100}%`,
                    }}
                  />
                </div>
                <div className='flex flex-wrap gap-x-4 gap-y-1 text-sm'>
                  <Legend color='bg-sky-500' label='จองแล้ว' n={s.booked} />
                  <Legend color='bg-amber-400' label='ล็อกรอชำระ' n={s.held} />
                  <Legend color='bg-zinc-400' label='ปิดไม่ขาย' n={s.blocked} />
                  <Legend color='bg-muted' label='ว่าง' n={s.available} />
                </div>
                <div className='flex gap-2'>
                  {s.awaitingReview > 0 && (
                    <Button asChild size='sm'>
                      <Link
                        to='/admin/bookings'
                        search={{
                          status: 'awaiting_review',
                          event: s.event.id,
                        }}
                      >
                        ตรวจสลิป {s.awaitingReview} รายการ
                      </Link>
                    </Button>
                  )}
                  <Button asChild size='sm' variant='outline'>
                    <Link
                      to='/admin/events/$eventId/layout'
                      params={{ eventId: s.event.id }}
                    >
                      แก้ผัง
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
        {!isLoading && stats.length === 0 && (
          <p className='text-muted-foreground'>ยังไม่มีงาน</p>
        )}
      </div>
    </AdminPage>
  )
}

function Kpi({
  title,
  value,
  sub,
  icon,
  link,
  loading,
}: {
  title: string
  value: React.ReactNode
  sub?: string
  icon?: React.ReactNode
  link?: React.ReactNode
  loading?: boolean
}) {
  return (
    <Card className='gap-2'>
      <CardHeader className='flex flex-row items-center justify-between pb-0'>
        <CardTitle className='text-sm font-medium'>{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className='h-8 w-20' />
        ) : (
          <div className='text-2xl font-bold tabular-nums'>{value}</div>
        )}
        <div className='flex items-center justify-between text-xs text-muted-foreground'>
          <span>{sub}</span>
          {link}
        </div>
      </CardContent>
    </Card>
  )
}

function Legend({
  color,
  label,
  n,
}: {
  color: string
  label: string
  n: number
}) {
  return (
    <span className='flex items-center gap-1.5'>
      <span className={`size-2.5 rounded-sm ${color}`} />
      {label} <b className='tabular-nums'>{n}</b>
    </span>
  )
}
