import { useEffect, useRef, useState } from 'react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  BoothTable,
  LayoutShape,
  McEvent,
  Zone,
} from '@/features/events/data/types'
import { ShapeSvg } from '@/features/events/layout/svg-items'

type Props = {
  event: McEvent
  zones: Zone[]
  tables: BoothTable[]
  shapes: LayoutShape[]
  activeZone: string | null
  selected: Set<string>
  onToggle: (t: BoothTable) => void
  /** shop logos of confirmed bookings, by table id */
  logos?: Map<string, string>
}

const GOLD = '#f5b301'

/** The floorplan customers tap to pick tables. */
export function BookingPlan({
  event,
  zones,
  tables,
  shapes,
  activeZone,
  selected,
  onToggle,
  logos,
}: Props) {
  const W = event.canvas_width
  const H = event.canvas_height
  const box = useRef<HTMLDivElement>(null)
  // null = follow the frame width; a number = the customer zoomed by hand
  const [zoom, setZoom] = useState<number | null>(null)
  const [fitZoom, setFitZoom] = useState(1)
  const zoneById = new Map(zones.map((z) => [z.id, z]))

  // crop to what is actually drawn so the plan fills the frame
  const items = [...tables, ...shapes]
  const pad = 30
  const minX = items.length ? Math.min(...items.map((i) => i.x)) - pad : 0
  const minY = items.length ? Math.min(...items.map((i) => i.y)) - pad : 0
  const maxX = items.length ? Math.max(...items.map((i) => i.x + i.w)) + pad : W
  const maxY = items.length ? Math.max(...items.map((i) => i.y + i.h)) + pad : H
  const vw = maxX - minX
  const vh = maxY - minY

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth - 2
      // phones: keep tables big enough to tap, the frame scrolls sideways
      setFitZoom(Math.min(2, Math.max(w / vw, w < 640 ? 0.5 : 0)))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [vw])

  const fit = () => setZoom(null)
  const z = zoom ?? fitZoom

  return (
    <div className='relative'>
      <div
        ref={box}
        className='max-h-[70vh] overflow-auto rounded-xl border bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:18px_18px]'
      >
        <svg
          width={vw * z}
          height={vh * z}
          viewBox={`${minX} ${minY} ${vw} ${vh}`}
          role='group'
          aria-label={`ผัง ${event.name}`}
          className='block select-none'
        >
          <defs>
            <pattern
              id='bk-hatch'
              width='8'
              height='8'
              patternUnits='userSpaceOnUse'
              patternTransform='rotate(45)'
            >
              <rect width='8' height='8' fill='#a1a1aa' />
              <path d='M0 0V8' stroke='#e4e4e7' strokeWidth='3' />
            </pattern>
          </defs>
          {event.floorplan_url && (
            <image
              href={event.floorplan_url}
              width={W}
              height={H}
              opacity={0.25}
              preserveAspectRatio='xMidYMid meet'
            />
          )}
          {shapes.map((s) => (
            <ShapeSvg key={s.id} shape={s} />
          ))}
          {tables.map((t) => {
            const zone = t.zone_id ? zoneById.get(t.zone_id) : undefined
            const free = t.status === 'available'
            const mine = selected.has(t.id)
            const dim = activeZone !== null && t.zone_id !== activeZone
            const fill = mine
              ? zone?.color
              : t.status === 'booked'
                ? '#71717a'
                : free
                  ? zone?.color
                  : 'url(#bk-hatch)'
            const fs = Math.max(
              9,
              Math.min(t.h * 0.4, (t.w / Math.max(t.code.length, 2)) * 1.45)
            )
            const price = t.price_override ?? zone?.price ?? 0
            const booked = t.status === 'booked'
            const logo = booked ? logos?.get(t.id) : undefined
            const r = Math.min(7, t.h / 5)
            const label =
              t.status === 'booked'
                ? 'จองแล้ว'
                : t.status === 'held'
                  ? 'มีคนกำลังจอง'
                  : t.status === 'blocked'
                    ? 'ไม่เปิดจอง'
                    : `฿${price.toLocaleString('th-TH')}`
            return (
              <g
                key={t.id}
                role='checkbox'
                aria-checked={mine}
                aria-disabled={!free}
                aria-label={`${t.code} ${label}`}
                tabIndex={free && !dim ? 0 : -1}
                onClick={() => free && onToggle(t)}
                onKeyDown={(e) => {
                  if (free && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    onToggle(t)
                  }
                }}
                className='outline-none [&:focus-visible>rect]:stroke-foreground'
                style={{
                  cursor: free ? 'pointer' : 'not-allowed',
                  // a booked table with a logo stays readable: only its gray tile is faded
                  opacity: dim ? 0.18 : booked && !logo ? 0.45 : 1,
                  transition: 'opacity .2s',
                }}
              >
                <title>{`${t.code} · ${zone?.name ?? ''} · ${label}`}</title>
                <rect
                  x={t.x}
                  y={t.y}
                  width={t.w}
                  height={t.h}
                  rx={r}
                  fill={fill ?? '#64748b'}
                  opacity={logo ? 0.45 : 1}
                  stroke={mine ? GOLD : 'transparent'}
                  strokeWidth={mine ? 5 : 3}
                />
                {logo && (
                  // whole logo on top, table code in a small strip under it
                  <image
                    href={logo}
                    x={t.x + 4}
                    y={t.y + 4}
                    width={t.w - 8}
                    height={t.h - 22}
                    preserveAspectRatio='xMidYMid meet'
                    opacity={0.6}
                    pointerEvents='none'
                  />
                )}
                <text
                  x={t.x + t.w / 2}
                  y={logo ? t.y + t.h - 9 : t.y + t.h / 2}
                  dominantBaseline='central'
                  textAnchor='middle'
                  fontSize={logo ? Math.min(12, fs) : fs}
                  fontWeight={700}
                  fill={
                    t.status === 'held' || t.status === 'blocked'
                      ? '#3f3f46'
                      : '#fff'
                  }
                  pointerEvents='none'
                >
                  {t.code}
                </text>
                {mine && (
                  <g pointerEvents='none'>
                    <circle cx={t.x + t.w} cy={t.y} r={11} fill={GOLD} />
                    <path
                      d={`M${t.x + t.w - 5} ${t.y}l3.5 3.5l6-7`}
                      stroke='#fff'
                      strokeWidth={2.6}
                      fill='none'
                      strokeLinecap='round'
                      strokeLinejoin='round'
                    />
                  </g>
                )}
              </g>
            )
          })}
        </svg>
      </div>
      <div className='absolute end-3 top-3 flex flex-col gap-1.5'>
        <Button
          size='icon'
          variant='secondary'
          className='size-9 shadow'
          aria-label='ซูมเข้า'
          onClick={() => setZoom(Math.min(3, z * 1.25))}
        >
          <ZoomIn />
        </Button>
        <Button
          size='icon'
          variant='secondary'
          className='size-9 shadow'
          aria-label='ซูมออก'
          onClick={() => setZoom(Math.max(0.2, z / 1.25))}
        >
          <ZoomOut />
        </Button>
        <Button
          size='icon'
          variant='secondary'
          className='size-9 shadow'
          aria-label='ดูทั้งผัง'
          onClick={fit}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  )
}

export function PlanLegend() {
  const item = (swatch: React.ReactNode, label: string) => (
    <span className='flex items-center gap-1.5'>
      {swatch}
      {label}
    </span>
  )
  return (
    <div className='flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground'>
      {item(
        <span className='size-3.5 rounded bg-gradient-to-br from-rose-500 via-amber-500 to-sky-500' />,
        'ว่าง (สีตามโซน)'
      )}
      {item(
        <span className='size-3.5 rounded bg-rose-500 ring-2 ring-[#f5b301] ring-offset-1 ring-offset-background' />,
        'ที่คุณเลือก'
      )}
      {item(<span className='size-3.5 rounded bg-zinc-500/50' />, 'จองแล้ว')}
      {item(
        <span className='size-3.5 rounded bg-[repeating-linear-gradient(45deg,#a1a1aa_0_3px,#e4e4e7_3px_6px)]' />,
        'มีคนกำลังจอง / ไม่เปิดจอง'
      )}
    </div>
  )
}
