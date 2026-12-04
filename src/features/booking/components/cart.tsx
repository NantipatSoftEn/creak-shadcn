import { ShoppingBag, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { BoothTable, Zone } from '@/features/events/data/types'
import { priceOf } from '../api'

type Props = {
  tables: BoothTable[]
  zones: Zone[]
  disabled?: boolean
  onRemove: (t: BoothTable) => void
  onClear: () => void
  onCheckout: () => void
}

export function Cart({
  tables,
  zones,
  disabled,
  onRemove,
  onClear,
  onCheckout,
}: Props) {
  const total = tables.reduce((s, t) => s + priceOf(t, zones), 0)
  return (
    <div className='flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm'>
      <div className='flex items-center justify-between'>
        <h3 className='flex items-center gap-2 font-semibold'>
          <ShoppingBag className='size-4' /> โต๊ะที่เลือก
          {tables.length > 0 && (
            <span className='rounded-full bg-primary px-2 text-xs text-primary-foreground'>
              {tables.length}
            </span>
          )}
        </h3>
        {tables.length > 0 && (
          <button
            type='button'
            onClick={onClear}
            className='text-xs text-muted-foreground underline'
          >
            ล้าง
          </button>
        )}
      </div>
      {tables.length === 0 ? (
        <p className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
          แตะโต๊ะที่ว่างบนผังเพื่อเลือก
          <br />
          เลือกได้หลายโต๊ะ
        </p>
      ) : (
        <ul className='flex max-h-64 flex-col gap-1.5 overflow-y-auto'>
          {tables.map((t) => {
            const z = zones.find((x) => x.id === t.zone_id)
            return (
              <li
                key={t.id}
                className='flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2'
              >
                <span
                  className='size-3 shrink-0 rounded-sm'
                  style={{ background: z?.color }}
                />
                <span className='font-semibold'>{t.code}</span>
                <span className='truncate text-xs text-muted-foreground'>
                  {z?.name}
                </span>
                <span className='ms-auto text-sm tabular-nums'>
                  ฿{priceOf(t, zones).toLocaleString('th-TH')}
                </span>
                <button
                  type='button'
                  aria-label={`เอา ${t.code} ออก`}
                  onClick={() => onRemove(t)}
                  className='rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground'
                >
                  <X className='size-4' />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className='flex items-baseline justify-between border-t pt-3'>
        <span className='text-sm text-muted-foreground'>รวม</span>
        <span className='text-2xl font-bold tabular-nums'>
          ฿{total.toLocaleString('th-TH')}
        </span>
      </div>
      <Button
        size='lg'
        className='h-12 text-base'
        disabled={!tables.length || disabled}
        onClick={onCheckout}
      >
        จอง {tables.length ? `${tables.length} โต๊ะ` : 'โต๊ะ'}
      </Button>
      <p className='text-center text-xs text-muted-foreground'>
        โอนเงินแล้วแนบสลิปในขั้นตอนถัดไป ระบบจะล็อกโต๊ะให้ทันทีที่ยืนยัน
      </p>
    </div>
  )
}
