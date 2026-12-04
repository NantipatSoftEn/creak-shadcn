import { useState } from 'react'
import { format } from 'date-fns'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  CalendarDays,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  LayoutGrid,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { AdminPage } from './components/admin-page'
import { EventFormDialog } from './components/event-form-dialog'
import { StatusBadge } from './components/status-badge'
import { useDashboardStats, useDeleteEvent, useEvents } from './data/api'
import { eventStatusLabel } from './data/constants'
import type { McEvent } from './data/types'

export function Events() {
  const { data: events, isLoading, error } = useEvents()
  const { data: stats } = useDashboardStats()
  const [editing, setEditing] = useState<McEvent | null | 'new'>(null)
  const [deleting, setDeleting] = useState<McEvent | null>(null)
  const del = useDeleteEvent()
  const navigate = useNavigate()

  return (
    <AdminPage
      title='งานอีเวนต์'
      desc='สร้างงาน กำหนดโซน ราคา และผังโต๊ะของแต่ละงาน'
      actions={
        <Button onClick={() => setEditing('new')}>
          <Plus /> สร้างงาน
        </Button>
      }
    >
      {error && <p className='text-destructive'>{error.message}</p>}
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
        {isLoading &&
          [0, 1, 2].map((i) => <Skeleton key={i} className='h-44' />)}
        {events?.map((ev) => {
          const s = stats?.find((x) => x.event.id === ev.id)
          return (
            <Card key={ev.id} className='gap-3'>
              <CardHeader className='flex flex-row items-start justify-between gap-2'>
                <div className='min-w-0'>
                  <CardTitle className='truncate text-lg'>
                    <Link
                      to='/admin/events/$eventId'
                      params={{ eventId: ev.id }}
                      className='hover:underline'
                    >
                      {ev.name}
                    </Link>
                  </CardTitle>
                  <CardDescription className='mt-1 flex flex-col gap-0.5'>
                    {ev.venue && (
                      <span className='flex items-center gap-1'>
                        <MapPin className='size-3.5' /> {ev.venue}
                      </span>
                    )}
                    {ev.starts_at && (
                      <span className='flex items-center gap-1'>
                        <CalendarDays className='size-3.5' />
                        {format(new Date(ev.starts_at), 'd MMM yyyy HH:mm')}
                      </span>
                    )}
                  </CardDescription>
                </div>
                <div className='flex items-center gap-1'>
                  <StatusBadge
                    status={ev.status}
                    label={eventStatusLabel[ev.status]}
                  />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant='ghost' size='icon' className='size-8'>
                        <MoreHorizontal />
                        <span className='sr-only'>เมนู</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align='end'>
                      <DropdownMenuItem onClick={() => setEditing(ev)}>
                        <Pencil /> แก้ไขข้อมูลงาน
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() =>
                          navigate({
                            to: '/admin/events/$eventId/layout',
                            params: { eventId: ev.id },
                          })
                        }
                      >
                        <LayoutGrid /> แก้ผังโต๊ะ
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant='destructive'
                        onClick={() => setDeleting(ev)}
                      >
                        <Trash2 /> ลบงาน
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardHeader>
              <CardContent className='grid gap-3'>
                <div className='grid grid-cols-4 gap-2 text-center text-sm'>
                  <Stat label='ทั้งหมด' value={s?.total} />
                  <Stat label='ว่าง' value={s?.available} />
                  <Stat label='ล็อก' value={s?.held} />
                  <Stat label='จองแล้ว' value={s?.booked} />
                </div>
                {s && s.total > 0 && (
                  <div className='flex h-2 overflow-hidden rounded-full bg-muted'>
                    <div
                      className='bg-sky-500'
                      style={{ width: `${(s.booked / s.total) * 100}%` }}
                    />
                    <div
                      className='bg-amber-400'
                      style={{ width: `${(s.held / s.total) * 100}%` }}
                    />
                  </div>
                )}
                <div className='flex gap-2'>
                  <Button
                    asChild
                    variant='outline'
                    size='sm'
                    className='flex-1'
                  >
                    <Link
                      to='/admin/events/$eventId'
                      params={{ eventId: ev.id }}
                    >
                      โซนและโต๊ะ
                    </Link>
                  </Button>
                  <Button asChild size='sm' className='flex-1'>
                    <Link
                      to='/admin/events/$eventId/layout'
                      params={{ eventId: ev.id }}
                    >
                      <LayoutGrid /> แก้ผัง
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
        {events?.length === 0 && (
          <p className='text-muted-foreground'>
            ยังไม่มีงาน กด “สร้างงาน” เพื่อเริ่ม
          </p>
        )}
      </div>

      <EventFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        event={editing === 'new' ? null : editing}
        onSaved={(ev) =>
          editing === 'new' &&
          navigate({ to: '/admin/events/$eventId', params: { eventId: ev.id } })
        }
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`ลบงาน ${deleting?.name ?? ''}?`}
        desc='โซน โต๊ะ และการจองทั้งหมดของงานนี้จะถูกลบด้วย และกู้คืนไม่ได้'
        confirmText='ลบงาน'
        cancelBtnText='ยกเลิก'
        destructive
        isLoading={del.isPending}
        handleConfirm={() =>
          deleting &&
          del.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('ลบงานแล้ว')
              setDeleting(null)
            },
          })
        }
      />
    </AdminPage>
  )
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className='rounded-md bg-muted/50 py-1.5'>
      <div className='text-lg font-semibold tabular-nums'>{value ?? '–'}</div>
      <div className='text-xs text-muted-foreground'>{label}</div>
    </div>
  )
}
