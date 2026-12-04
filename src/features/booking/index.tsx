import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { getRouteApi } from '@tanstack/react-router'
import { th } from 'date-fns/locale'
import { CalendarDays, MapPin, Receipt } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { ThemeSwitch } from '@/components/theme-switch'
import { useTables, useTablesRealtime } from '@/features/events/data/api'
import type { BoothTable } from '@/features/events/data/types'
import { priceOf, useBookedLogos, usePublicEvent } from './api'
import { BookingPlan, PlanLegend } from './components/booking-plan'
import { Cart } from './components/cart'
import { CheckoutDialog } from './components/checkout-dialog'
import { SlipForm } from './components/slip-form'
import { ZoneCards } from './components/zone-cards'

const route = getRouteApi('/book/$slug')

export function BookTables() {
  const { slug } = route.useParams()
  const { data, isLoading, error } = usePublicEvent(slug)

  if (isLoading)
    return (
      <Shell>
        <Skeleton className='h-[70vh] rounded-xl' />
      </Shell>
    )
  if (error || !data)
    return (
      <Shell>
        <div className='grid place-items-center gap-2 py-24 text-center'>
          <h1 className='text-2xl font-bold'>ไม่พบงานนี้</h1>
          <p className='text-muted-foreground'>
            {error?.message ?? 'งานอาจยังไม่เปิดให้จอง หรือลิงก์ไม่ถูกต้อง'}
          </p>
        </div>
      </Shell>
    )
  return <BookingView {...data} />
}

function BookingView({
  event,
  zones,
  shapes,
}: NonNullable<ReturnType<typeof usePublicEvent>['data']>) {
  const { data: tables = [] } = useTables(event.id)
  useTablesRealtime(event.id)
  const bookedKey = tables
    .filter((t) => t.status === 'booked')
    .map((t) => t.id)
    .sort()
    .join(',')
  const { data: logos } = useBookedLogos(event.id, bookedKey)
  const [activeZone, setActiveZone] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [checkout, setCheckout] = useState(false)
  const [slipOpen, setSlipOpen] = useState(false)
  const isOpen = event.status === 'open'

  // drop picks that someone else just took
  const selected = useMemo(() => {
    const free = new Set(
      tables.filter((t) => t.status === 'available').map((t) => t.id)
    )
    return new Set([...picked].filter((id) => free.has(id)))
  }, [picked, tables])
  const selectedTables = tables
    .filter((t) => selected.has(t.id))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))

  const zoneStats = zones.map((zone) => {
    const zt = tables.filter(
      (t) => t.zone_id === zone.id && t.status !== 'blocked'
    )
    return {
      zone,
      total: zt.length,
      available: zt.filter((t) => t.status === 'available').length,
    }
  })
  const sellable = tables.filter((t) => t.status !== 'blocked')
  const counts = {
    free: sellable.filter((t) => t.status === 'available').length,
    booked: sellable.filter((t) => t.status === 'booked').length,
    held: sellable.filter((t) => t.status === 'held').length,
    total: sellable.length,
  }

  const toggle = (t: BoothTable) => {
    if (!isOpen) return toast.info('งานนี้ยังไม่เปิดให้จอง')
    setPicked((p) => {
      const n = new Set([...p].filter((id) => selected.has(id)))
      if (n.has(t.id)) n.delete(t.id)
      else n.add(t.id)
      return n
    })
  }

  return (
    <Shell>
      {/* hero */}
      <section className='relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-background p-6 sm:p-8'>
        <div className='flex flex-wrap items-end justify-between gap-4'>
          <div>
            <p className='text-sm font-medium tracking-widest text-muted-foreground uppercase'>
              จองโต๊ะขายการ์ด
            </p>
            <h1 className='mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl'>
              {event.name}
            </h1>
            <div className='mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground'>
              {event.starts_at && (
                <span className='flex items-center gap-1.5'>
                  <CalendarDays className='size-4' />
                  {format(
                    new Date(event.starts_at),
                    'EEEE d MMMM yyyy · HH:mm',
                    {
                      locale: th,
                    }
                  )}
                </span>
              )}
              {event.venue && (
                <span className='flex items-center gap-1.5'>
                  <MapPin className='size-4' /> {event.venue}
                </span>
              )}
            </div>
          </div>
          <Button variant='outline' onClick={() => setSlipOpen(true)}>
            <Receipt /> ส่งสลิปการจองเดิม
          </Button>
        </div>
        <div className='mt-6 flex flex-wrap gap-2'>
          <Pill
            value={counts.free}
            label='โต๊ะว่าง'
            tone='text-emerald-600 dark:text-emerald-400'
          />
          <Pill
            value={counts.held}
            label='กำลังจอง'
            tone='text-amber-600 dark:text-amber-400'
          />
          <Pill value={counts.booked} label='จองแล้ว' />
          <Pill value={counts.total} label='ทั้งหมด' />
          <Pill value={zones.length} label='โซน' />
        </div>
        {!isOpen && (
          <p className='mt-4 rounded-lg bg-amber-500/15 px-3 py-2 text-sm text-amber-800 dark:text-amber-300'>
            งานนี้ยังไม่เปิดให้จอง ดูผังได้อย่างเดียว
          </p>
        )}
      </section>

      {/* zone filter */}
      <section className='grid gap-3'>
        <div className='flex items-center justify-between'>
          <h2 className='text-lg font-semibold'>เลือกโซน</h2>
          {activeZone && (
            <button
              type='button'
              className='text-sm text-muted-foreground underline'
              onClick={() => setActiveZone(null)}
            >
              แสดงทุกโซน
            </button>
          )}
        </div>
        <ZoneCards
          stats={zoneStats}
          active={activeZone}
          onChange={setActiveZone}
        />
      </section>

      {/* plan + cart */}
      <section className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]'>
        <div className='flex min-w-0 flex-col gap-3'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <h2 className='text-lg font-semibold'>ผังโต๊ะ</h2>
            <PlanLegend />
          </div>
          <BookingPlan
            event={event}
            zones={zones}
            tables={tables}
            shapes={shapes}
            activeZone={activeZone}
            selected={selected}
            onToggle={toggle}
            logos={logos}
          />
        </div>
        <div className='hidden lg:block'>
          <div className='sticky top-4'>
            <Cart
              tables={selectedTables}
              zones={zones}
              disabled={!isOpen}
              onRemove={toggle}
              onClear={() => setPicked(new Set())}
              onCheckout={() => setCheckout(true)}
            />
          </div>
        </div>
      </section>

      {/* mobile bottom bar */}
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 backdrop-blur transition-transform lg:hidden',
          selectedTables.length ? 'translate-y-0' : 'translate-y-full'
        )}
      >
        <div className='mx-auto flex max-w-3xl items-center gap-3'>
          <div className='min-w-0 flex-1'>
            <div className='truncate text-sm font-medium'>
              {selectedTables.map((t) => t.code).join(', ')}
            </div>
            <div className='text-xl font-bold tabular-nums'>
              ฿
              {selectedTables
                .reduce((s, t) => s + priceOf(t, zones), 0)
                .toLocaleString('th-TH')}
            </div>
          </div>
          <Button
            size='lg'
            onClick={() => setCheckout(true)}
            disabled={!isOpen}
          >
            จอง {selectedTables.length} โต๊ะ
          </Button>
        </div>
      </div>
      <div className='h-20 lg:hidden' />

      <CheckoutDialog
        open={checkout}
        onOpenChange={setCheckout}
        event={event}
        tables={selectedTables}
        zones={zones}
        onBooked={() => setPicked(new Set())}
      />
      <Dialog open={slipOpen} onOpenChange={setSlipOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>ส่งสลิปการจองเดิม</DialogTitle>
            <DialogDescription>
              ใช้เลขจองและเบอร์โทรที่กรอกตอนจอง
            </DialogDescription>
          </DialogHeader>
          <SlipForm onDone={() => setSlipOpen(false)} />
        </DialogContent>
      </Dialog>
    </Shell>
  )
}

function Pill({
  value,
  label,
  tone,
}: {
  value: number
  label: string
  tone?: string
}) {
  return (
    <span className='inline-flex items-baseline gap-1.5 rounded-full border bg-background/80 px-4 py-1.5 text-sm shadow-sm'>
      <b className={cn('text-base tabular-nums', tone)}>{value}</b>
      <span className='text-muted-foreground'>{label}</span>
    </span>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className='min-h-svh bg-background'>
      <header className='sticky top-0 z-30 border-b bg-background/80 backdrop-blur'>
        <div className='mx-auto flex h-14 max-w-7xl items-center justify-between px-4'>
          <span className='text-lg font-extrabold tracking-tight'>
            MAYU<span className='text-primary/60'>CARD</span>
          </span>
          <ThemeSwitch />
        </div>
      </header>
      <main className='mx-auto grid max-w-7xl gap-6 px-4 py-6'>{children}</main>
    </div>
  )
}
