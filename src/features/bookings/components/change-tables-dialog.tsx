import { useMemo, useState } from 'react'
import { ArrowRight, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { priceOf } from '@/features/booking/api'
import { BookingPlan } from '@/features/booking/components/booking-plan'
import {
  useChangeBookingTables,
  useEvent,
  useShapes,
  useTables,
  useTablesRealtime,
  useZones,
} from '@/features/events/data/api'
import { baht } from '@/features/events/data/constants'
import type {
  BoothTable,
  BookingWithDetails,
} from '@/features/events/data/types'

/** Admin picks the booking's new tables on the floorplan. */
export function ChangeTablesDialog({
  booking,
  open,
  onOpenChange,
}: {
  booking: BookingWithDetails
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[94svh] gap-0 overflow-y-auto p-0 sm:max-w-5xl'>
        {open && (
          <ChangeTablesBody
            booking={booking}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChangeTablesBody({
  booking: b,
  onClose,
}: {
  booking: BookingWithDetails
  onClose: () => void
}) {
  const eventId = b.event_id
  const { data: event } = useEvent(eventId)
  const { data: zones = [] } = useZones(eventId)
  const { data: shapes = [] } = useShapes(eventId)
  const { data: rawTables = [] } = useTables(eventId)
  useTablesRealtime(eventId)
  const change = useChangeBookingTables()

  const currentIds = useMemo(
    () =>
      new Set(
        b.booking_tables.map((x) => x.table?.id).filter(Boolean) as string[]
      ),
    [b]
  )
  const [picked, setPicked] = useState<Set<string>>(() => new Set(currentIds))
  const [note, setNote] = useState('')

  // this booking's own tables count as free here, so they can be kept or dropped
  const tables = useMemo(
    () =>
      rawTables.map((t) =>
        currentIds.has(t.id) ? { ...t, status: 'available' as const } : t
      ),
    [rawTables, currentIds]
  )
  const byId = new Map(tables.map((t) => [t.id, t]))
  const chosen = [...picked]
    .map((id) => byId.get(id))
    .filter((t): t is BoothTable => !!t)
    .sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true }))
  const before = rawTables
    .filter((t) => currentIds.has(t.id))
    .sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true }))

  // electricity is charged once per shop, not per table
  const power = b.needs_power ? (event?.power_fee ?? 0) : 0
  const newTotal = chosen.reduce((s, t) => s + priceOf(t, zones), 0) + power
  const diff = newTotal - b.total_amount
  const unchanged =
    picked.size === currentIds.size &&
    [...picked].every((id) => currentIds.has(id))

  const toggle = (t: BoothTable) =>
    setPicked((p) => {
      const n = new Set(p)
      if (n.has(t.id)) n.delete(t.id)
      else n.add(t.id)
      return n
    })

  const save = () =>
    change.mutate(
      {
        bookingId: b.id,
        tableIds: [...picked],
        note: note.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`ย้ายโต๊ะแล้ว · ยอดใหม่ ${baht(newTotal)}`)
          onClose()
        },
        onError: (e) =>
          toast.error(
            e.message.includes('no longer available')
              ? 'มีโต๊ะที่เลือกถูกจองไปแล้ว ลองเลือกใหม่'
              : e.message
          ),
      }
    )

  const zoneColor = (t: BoothTable) =>
    zones.find((z) => z.id === t.zone_id)?.color ?? '#64748b'
  const chip = (t: BoothTable) => (
    <span
      key={t.id}
      className='rounded px-1.5 py-0.5 text-xs font-semibold text-white'
      style={{ backgroundColor: zoneColor(t) }}
    >
      {t.code}
    </span>
  )

  return (
    <>
      <DialogHeader className='border-b px-6 pt-6 pb-4 text-start'>
        <DialogTitle>
          เปลี่ยนโต๊ะ · {b.shop_name || b.customer_name}
        </DialogTitle>
        <DialogDescription>
          {b.booking_no} · แตะโต๊ะบนผังเพื่อเพิ่มหรือเอาออก
          โต๊ะเดิมของร้านนี้เลือกได้ โต๊ะที่ไม่ได้เลือกจะถูกปลดให้ว่าง
        </DialogDescription>
      </DialogHeader>

      <div className='grid gap-4 px-6 py-4'>
        {event ? (
          <BookingPlan
            event={event}
            zones={zones}
            tables={tables}
            shapes={shapes}
            activeZone={null}
            selected={picked}
            onToggle={toggle}
          />
        ) : (
          <div className='flex h-64 items-center justify-center text-muted-foreground'>
            <Loader2 className='animate-spin' />
          </div>
        )}

        <div className='grid gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center'>
          <div className='grid gap-1.5'>
            <span className='text-xs text-muted-foreground'>โต๊ะเดิม</span>
            <div className='flex flex-wrap gap-1'>{before.map(chip)}</div>
            <span className='text-sm tabular-nums'>{baht(b.total_amount)}</span>
          </div>
          <ArrowRight className='hidden text-muted-foreground sm:block' />
          <div className='grid gap-1.5'>
            <span className='text-xs text-muted-foreground'>
              โต๊ะใหม่ ({chosen.length})
            </span>
            <div className='flex flex-wrap gap-1'>
              {chosen.length ? (
                chosen.map(chip)
              ) : (
                <span className='text-sm text-destructive'>
                  ยังไม่ได้เลือกโต๊ะ
                </span>
              )}
            </div>
            <span className='text-sm tabular-nums'>
              {baht(newTotal)}
              {diff !== 0 && (
                <span
                  className={cn(
                    'ms-2 font-medium',
                    diff > 0 ? 'text-amber-600' : 'text-emerald-600'
                  )}
                >
                  {diff > 0
                    ? `เก็บเพิ่ม ${baht(diff)}`
                    : `คืนเงิน ${baht(-diff)}`}
                </span>
              )}
            </span>
          </div>
        </div>

        <Input
          placeholder='หมายเหตุแอดมิน (ไม่บังคับ) เช่น ย้ายตามคำขอลูกค้า'
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <DialogFooter className='border-t px-6 py-4'>
        <Button variant='outline' onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          onClick={save}
          disabled={unchanged || chosen.length === 0 || change.isPending}
        >
          {change.isPending && <Loader2 className='animate-spin' />}
          บันทึกการย้ายโต๊ะ
        </Button>
      </DialogFooter>
    </>
  )
}
