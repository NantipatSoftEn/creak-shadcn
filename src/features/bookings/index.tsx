import { useMemo, useState } from 'react'
import { formatDistanceToNow, format } from 'date-fns'
import { getRouteApi } from '@tanstack/react-router'
import { th } from 'date-fns/locale'
import { ArrowLeftRight, RefreshCw, Store } from 'lucide-react'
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
  useLogoUrls,
} from '@/features/events/data/api'
import { baht, bookingStatusLabel } from '@/features/events/data/constants'
import type {
  BookingStatus,
  BookingWithDetails,
} from '@/features/events/data/types'
import { canChangeTables } from './can-change'
import { BookingSheet } from './components/booking-sheet'
import { ChangeTablesDialog } from './components/change-tables-dialog'
import { MoneyBadges } from './components/payment-ledger'
import {
  matchesMoneyFilter,
  type MoneyFilter,
  moneyFilterLabel,
  moneyOf,
} from './payment-flags'
import { approvedBySlip2Go, SLIP2GO_LABEL } from './slip2go'

const route = getRouteApi('/admin/_authenticated/bookings/')

const TABS: (BookingStatus | 'all')[] = [
  'awaiting_review',
  'pending_payment',
  'partially_paid',
  'confirmed',
  'rejected',
  'all',
]

export function Bookings() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const status = search.status ?? 'awaiting_review'
  const eventId = search.event
  const flag = search.flag
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [moveId, setMoveId] = useState<string | null>(null)
  const { data: events = [] } = useEvents()
  const { data = [], isLoading, error } = useBookings({ eventId, status })
  const release = useReleaseExpired()
  useBookingsRealtime()

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const byFlag = flag
      ? data.filter((b) => matchesMoneyFilter(moneyOf(b), flag))
      : data
    if (!s) return byFlag
    return byFlag.filter((b) =>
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
  }, [data, q, flag])
  const open = data.find((b) => b.id === openId) ?? null
  const moving = data.find((b) => b.id === moveId) ?? null
  const { data: logoUrls, isError: logoError } = useLogoUrls(
    rows.map((b) => b.logo_path).filter((p): p is string => !!p)
  )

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
        <Select
          value={flag ?? 'all'}
          onValueChange={(v) =>
            navigate({
              search: (p) => ({
                ...p,
                flag: v === 'all' ? undefined : (v as MoneyFilter),
              }),
              replace: true,
            })
          }
        >
          <SelectTrigger className='h-9 w-40'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>ทุกยอดเงิน</SelectItem>
            {(Object.keys(moneyFilterLabel) as MoneyFilter[]).map((k) => (
              <SelectItem key={k} value={k}>
                {moneyFilterLabel[k]}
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
              <TableHead>ร้าน / ลูกค้า</TableHead>
              <TableHead>โต๊ะ</TableHead>
              <TableHead className='text-end'>ยอด</TableHead>
              <TableHead className='text-end'>ชำระแล้ว / คงเหลือ</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className='hidden lg:table-cell'>งาน</TableHead>
              <TableHead className='hidden md:table-cell'>เวลา</TableHead>
              <TableHead className='w-0' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => {
              const slip = b.payment_slips[0]
              const m = moneyOf(b)
              const pendingSlip = b.payment_slips.some(
                (x) => x.status === 'pending'
              )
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
                    <div className='flex items-center gap-3'>
                      <ShopLogo
                        url={b.logo_path ? logoUrls?.get(b.logo_path) : null}
                        hasLogo={!!b.logo_path && !logoError}
                      />
                      <div className='min-w-0'>
                        <div className='truncate font-semibold'>
                          {b.shop_name || (
                            <span className='font-normal text-muted-foreground'>
                              (ไม่ระบุร้าน)
                            </span>
                          )}
                        </div>
                        <div className='truncate text-sm'>
                          {b.customer_name}
                        </div>
                        <div className='text-xs text-muted-foreground'>
                          {b.phone}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <TableChips items={b.booking_tables} />
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {baht(b.total_amount)}
                    {m.minPercent == null &&
                      slip?.status === 'pending' &&
                      slip.amount != null &&
                      slip.amount !== m.remaining && (
                        <div className='text-xs text-destructive'>
                          สลิป {baht(slip.amount)}
                        </div>
                      )}
                  </TableCell>
                  <TableCell className='text-end text-sm tabular-nums'>
                    <div className='text-emerald-700 dark:text-emerald-400'>
                      {baht(m.paid)}
                    </div>
                    <div
                      className={
                        m.remaining > 0
                          ? 'text-muted-foreground'
                          : 'text-muted-foreground/50'
                      }
                    >
                      {m.remaining > 0 ? `ค้าง ${baht(m.remaining)}` : 'ครบ'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={b.status}
                      label={bookingStatusLabel[b.status]}
                    />
                    {b.status === 'confirmed' && approvedBySlip2Go(slip) && (
                      <div className='mt-1 text-xs text-emerald-700 dark:text-emerald-400'>
                        {SLIP2GO_LABEL}
                      </div>
                    )}
                    <MoneyBadges
                      overdue={m.overdue}
                      refund={m.refund}
                      stranded={m.stranded}
                      pendingSlip={
                        pendingSlip && b.status !== 'awaiting_review'
                      }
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
                  <TableCell className='text-end'>
                    {canChangeTables(b.status) && (
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={(e) => {
                          e.stopPropagation()
                          setMoveId(b.id)
                        }}
                      >
                        <ArrowLeftRight /> เปลี่ยนโต๊ะ
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className='h-24 text-center'>
                  ไม่มีรายการ
                </TableCell>
              </TableRow>
            )}
            {isLoading && (
              <TableRow>
                <TableCell colSpan={9} className='h-24 text-center'>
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
        onChangeTables={(id) => {
          setOpenId(null)
          setMoveId(id)
        }}
      />
      {moving && (
        <ChangeTablesDialog
          booking={moving}
          open={!!moving}
          onOpenChange={(o) => !o && setMoveId(null)}
        />
      )}
    </AdminPage>
  )
}

function ShopLogo({
  url,
  hasLogo,
}: {
  url: string | null | undefined
  hasLogo: boolean
}) {
  return (
    <div className='flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white'>
      {url ? (
        <img
          src={url}
          alt=''
          loading='lazy'
          className='size-full object-contain'
        />
      ) : hasLogo ? (
        <span className='size-full animate-pulse bg-muted' />
      ) : (
        <Store className='size-6 text-zinc-400' />
      )}
    </div>
  )
}

type Chip = { label: string; count: number; color: string; zone: string }

/** S01,S02,S03,S05 -> "S01–S03", "S05": runs of neighbouring tables in one zone become one chip. */
function chipsOf(items: BookingWithDetails['booking_tables']): Chip[] {
  const parse = (code: string) => {
    const m = /^(.*?)(\d+)$/.exec(code)
    return m ? { pre: m[1], n: Number(m[2]) } : { pre: code, n: NaN }
  }
  const tables = items
    .map((x) => x.table)
    .filter((t): t is NonNullable<typeof t> => !!t)
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
  const chips: Chip[] = []
  let run: {
    first: string
    last: string
    count: number
    color: string
    zone: string
    pre: string
    n: number
  } | null = null
  const flush = () => {
    if (!run) return
    chips.push({
      label: run.count > 1 ? `${run.first}–${run.last}` : run.first,
      count: run.count,
      color: run.color,
      zone: run.zone,
    })
  }
  for (const t of tables) {
    const { pre, n } = parse(t.code)
    const color = t.zone?.color ?? '#64748b'
    if (run && run.pre === pre && run.color === color && n === run.n + 1) {
      run.last = t.code
      run.n = n
      run.count++
      continue
    }
    flush()
    run = {
      first: t.code,
      last: t.code,
      count: 1,
      color,
      zone: t.zone?.name ?? '',
      pre,
      n,
    }
  }
  flush()
  return chips
}

function TableChips({
  items,
}: {
  items: BookingWithDetails['booking_tables']
}) {
  const chips = chipsOf(items)
  return (
    <div className='flex max-w-64 flex-wrap items-center gap-1'>
      {chips.map((c) => (
        <span
          key={c.label}
          title={`${c.zone}${c.count > 1 ? ` · ${c.count} โต๊ะ` : ''}`}
          className='inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-white shadow-sm'
          style={{ backgroundColor: c.color }}
        >
          {c.label}
          {c.count > 1 && (
            <span className='rounded bg-black/25 px-1 text-[10px] font-medium'>
              {c.count}
            </span>
          )}
        </span>
      ))}
      {items.length > 1 && (
        <span className='ms-0.5 text-xs text-muted-foreground'>
          รวม {items.length} โต๊ะ
        </span>
      )}
    </div>
  )
}
