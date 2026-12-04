import { useMemo, useState } from 'react'
import { formatDistanceToNow, format } from 'date-fns'
import { getRouteApi } from '@tanstack/react-router'
import { th } from 'date-fns/locale'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AdminPage } from '@/features/events/components/admin-page'
import { StatusBadge } from '@/features/events/components/status-badge'
import {
  useBookings,
  useBookingsRealtime,
  useEvents,
  useReleaseExpired,
} from '@/features/events/data/api'
import { baht, bookingStatusLabel } from '@/features/events/data/constants'
import type { BookingStatus } from '@/features/events/data/types'
import { BookingSheet } from './components/booking-sheet'

const route = getRouteApi('/_authenticated/bookings/')

const TABS: (BookingStatus | 'all')[] = [
  'awaiting_review',
  'pending_payment',
  'confirmed',
  'rejected',
  'all',
]

export function Bookings() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const status = search.status ?? 'awaiting_review'
  const eventId = search.event
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const { data: events = [] } = useEvents()
  const { data = [], isLoading, error } = useBookings({ eventId, status })
  const release = useReleaseExpired()
  useBookingsRealtime()

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return data
    return data.filter((b) =>
      [
        b.booking_no,
        b.customer_name,
        b.phone,
        b.shop_name,
        b.line_id,
        ...b.booking_tables.map((x) => x.table?.code),
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(s))
    )
  }, [data, q])
  const open = data.find((b) => b.id === openId) ?? null

  return (
    <AdminPage
      title='การจองและสลิป'
      desc='ตรวจสลิปโอนเงิน อนุมัติหรือปฏิเสธ แล้วระบบจะอัปเดตสถานะโต๊ะให้เอง'
      actions={
        <Button
          variant='outline'
          onClick={() =>
            release.mutate(undefined, {
              onSuccess: (n) =>
                toast.success(
                  n
                    ? `ปลดโต๊ะที่หมดเวลาแล้ว ${n} โต๊ะ`
                    : 'ไม่มีการจองที่หมดเวลา'
                ),
            })
          }
        >
          <RefreshCw /> ปลดโต๊ะที่หมดเวลา
        </Button>
      }
    >
      <div className='flex flex-wrap items-center gap-2'>
        <Tabs
          value={status}
          onValueChange={(v) =>
            navigate({
              search: (p) => ({ ...p, status: v as BookingStatus | 'all' }),
              replace: true,
            })
          }
        >
          <TabsList>
            {TABS.map((s) => (
              <TabsTrigger key={s} value={s}>
                {s === 'all' ? 'ทั้งหมด' : bookingStatusLabel[s]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Select
          value={eventId ?? 'all'}
          onValueChange={(v) =>
            navigate({
              search: (p) => ({ ...p, event: v === 'all' ? undefined : v }),
              replace: true,
            })
          }
        >
          <SelectTrigger className='h-9 w-44'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>ทุกงาน</SelectItem>
            {events.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder='ค้นหา เลขจอง ชื่อ เบอร์ โต๊ะ'
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className='h-9 w-60'
        />
      </div>

      {error && <p className='text-destructive'>{error.message}</p>}
      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เลขจอง</TableHead>
              <TableHead>ลูกค้า</TableHead>
              <TableHead>โต๊ะ</TableHead>
              <TableHead className='text-end'>ยอด</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className='hidden lg:table-cell'>งาน</TableHead>
              <TableHead className='hidden md:table-cell'>เวลา</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => {
              const slip = b.payment_slips[0]
              return (
                <TableRow
                  key={b.id}
                  className='cursor-pointer'
                  onClick={() => setOpenId(b.id)}
                >
                  <TableCell className='font-mono text-xs'>
                    {b.booking_no}
                  </TableCell>
                  <TableCell>
                    <div className='font-medium'>{b.customer_name}</div>
                    <div className='text-xs text-muted-foreground'>
                      {b.phone}
                      {b.shop_name && ` · ${b.shop_name}`}
                    </div>
                  </TableCell>
                  <TableCell className='max-w-40 truncate'>
                    {b.booking_tables
                      .map((x) => x.table?.code)
                      .filter(Boolean)
                      .join(', ')}
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {baht(b.total_amount)}
                    {slip?.amount != null && slip.amount !== b.total_amount && (
                      <div className='text-xs text-destructive'>
                        สลิป {baht(slip.amount)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={b.status}
                      label={bookingStatusLabel[b.status]}
                    />
                  </TableCell>
                  <TableCell className='hidden lg:table-cell'>
                    {b.event?.name}
                  </TableCell>
                  <TableCell
                    className='hidden text-xs text-muted-foreground md:table-cell'
                    title={format(new Date(b.created_at), 'd MMM yyyy HH:mm')}
                  >
                    {formatDistanceToNow(new Date(b.created_at), {
                      addSuffix: true,
                      locale: th,
                    })}
                  </TableCell>
                </TableRow>
              )
            })}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className='h-24 text-center'>
                  ไม่มีรายการ
                </TableCell>
              </TableRow>
            )}
            {isLoading && (
              <TableRow>
                <TableCell colSpan={7} className='h-24 text-center'>
                  กำลังโหลด…
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <BookingSheet
        booking={open}
        onOpenChange={(o) => !o && setOpenId(null)}
      />
    </AdminPage>
  )
}
