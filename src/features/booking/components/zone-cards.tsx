import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Zone } from '@/features/events/data/types'

export type ZoneStat = {
  zone: Zone
  total: number
  available: number
}

type Props = {
  stats: ZoneStat[]
  active: string | null
  onChange: (zoneId: string | null) => void
}

/** Zone filter: one card per zone with price and how many tables are left. */
export function ZoneCards({ stats, active, onChange }: Props) {
  return (
    <div
      role='radiogroup'
      aria-label='เลือกโซน'
      className='-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 xl:grid-cols-5'
    >
      {stats.map(({ zone, total, available }) => {
        const on = active === zone.id
        const soldOut = available === 0
        const pct = total ? (available / total) * 100 : 0
        return (
          <button
            key={zone.id}
            type='button'
            role='radio'
            aria-checked={on}
            onClick={() => onChange(on ? null : zone.id)}
            style={{ '--zc': zone.color } as React.CSSProperties}
            className={cn(
              'group relative w-44 shrink-0 snap-start overflow-hidden rounded-xl border bg-card p-3 text-start transition-all sm:p-4 md:w-auto',
              'hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-[var(--zc)] focus-visible:outline-none',
              on &&
                'border-[var(--zc)] bg-[color-mix(in_oklab,var(--zc)_8%,var(--card))] shadow-md ring-1 ring-[var(--zc)]',
              soldOut && !on && 'opacity-60'
            )}
          >
            <span className='absolute inset-y-0 start-0 w-1 bg-[var(--zc)]' />
            <div className='flex items-start justify-between gap-2'>
              <span className='flex items-center gap-2 font-semibold'>
                <span className='size-2.5 rounded-full bg-[var(--zc)]' />
                {zone.name}
              </span>
              {on ? (
                <span className='flex size-5 items-center justify-center rounded-full bg-[var(--zc)] text-white'>
                  <Check className='size-3.5' />
                </span>
              ) : (
                soldOut && (
                  <span className='rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground'>
                    เต็มแล้ว
                  </span>
                )
              )}
            </div>
            <div className='mt-1 text-sm text-muted-foreground tabular-nums'>
              ฿{zone.price.toLocaleString('th-TH')} / โต๊ะ
            </div>
            <div className='mt-3 flex items-baseline gap-1.5'>
              <span
                className={cn(
                  'text-2xl leading-none font-bold tabular-nums sm:text-3xl',
                  soldOut ? 'text-muted-foreground' : 'text-[var(--zc)]'
                )}
              >
                {available}
              </span>
              <span className='text-sm text-muted-foreground'>
                ว่าง จาก {total}
              </span>
            </div>
            <div className='mt-3 h-1.5 overflow-hidden rounded-full bg-muted'>
              <div
                className='h-full rounded-full bg-[var(--zc)] transition-[width]'
                style={{ width: `${pct}%` }}
              />
            </div>
          </button>
        )
      })}
    </div>
  )
}
