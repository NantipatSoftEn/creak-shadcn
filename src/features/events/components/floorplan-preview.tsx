import type { BoothTable, LayoutShape, McEvent, Zone } from '../data/types'
import { ShapeSvg, TableSvg } from '../layout/svg-items'

/** Read-only floorplan, coloured by zone and greyed out when not available. */
export function FloorplanPreview({
  event,
  zones,
  tables,
  shapes,
}: {
  event: McEvent
  zones: Zone[]
  tables: BoothTable[]
  shapes: LayoutShape[]
}) {
  const zoneById = new Map(zones.map((z) => [z.id, z]))
  return (
    <svg
      viewBox={`0 0 ${event.canvas_width} ${event.canvas_height}`}
      className='h-auto w-full max-w-5xl'
      role='img'
      aria-label={`ผัง ${event.name}`}
    >
      <rect
        width={event.canvas_width}
        height={event.canvas_height}
        className='fill-background'
      />
      {event.floorplan_url && (
        <image
          href={event.floorplan_url}
          width={event.canvas_width}
          height={event.canvas_height}
          preserveAspectRatio='xMidYMid meet'
          opacity={0.35}
        />
      )}
      {shapes.map((s) => (
        <ShapeSvg key={s.id} shape={s} />
      ))}
      {tables.map((t) => (
        <TableSvg
          key={t.id}
          table={t}
          zone={t.zone_id ? zoneById.get(t.zone_id) : undefined}
          showStatus
        />
      ))}
    </svg>
  )
}
