import type { BoothTable, LayoutShape, Zone } from '../data/types'

const FALLBACK = '#64748b'

type TableSvgProps = {
  table: Pick<BoothTable, 'code' | 'x' | 'y' | 'w' | 'h' | 'status'>
  zone?: Pick<Zone, 'color'>
  selected?: boolean
  /** Grey out tables that are held, booked or blocked. */
  showStatus?: boolean
} & React.SVGProps<SVGGElement>

export function TableSvg({
  table: t,
  zone,
  selected,
  showStatus,
  children,
  ...rest
}: TableSvgProps) {
  const color = zone?.color ?? FALLBACK
  const off = showStatus && t.status !== 'available'
  const fs = Math.max(
    8,
    Math.min(t.h * 0.42, (t.w / Math.max(t.code.length, 2)) * 1.5)
  )
  return (
    <g {...rest}>
      <rect
        x={t.x}
        y={t.y}
        width={t.w}
        height={t.h}
        rx={Math.min(6, t.h / 5)}
        fill={off ? '#9ca3af' : color}
        opacity={off ? 0.55 : 1}
        stroke={
          selected
            ? 'var(--foreground)'
            : t.status === 'held' && showStatus
              ? '#f59e0b'
              : 'none'
        }
        strokeWidth={selected ? 3 : 2.5}
        strokeDasharray={!selected && t.status === 'held' ? '5 3' : undefined}
      />
      <text
        x={t.x + t.w / 2}
        y={t.y + t.h / 2}
        dominantBaseline='central'
        textAnchor='middle'
        fontSize={fs}
        fontWeight={600}
        fill='#fff'
        pointerEvents='none'
        style={{ userSelect: 'none' }}
      >
        {t.code}
      </text>
      {showStatus && t.status === 'blocked' && (
        <path
          d={`M${t.x + 4} ${t.y + 4}L${t.x + t.w - 4} ${t.y + t.h - 4}`}
          stroke='#fff'
          strokeWidth={2}
          opacity={0.6}
          pointerEvents='none'
        />
      )}
      {children}
    </g>
  )
}

type ShapeSvgProps = {
  shape: Pick<LayoutShape, 'kind' | 'label' | 'color' | 'x' | 'y' | 'w' | 'h'>
  selected?: boolean
} & React.SVGProps<SVGGElement>

export function ShapeSvg({ shape: s, selected, ...rest }: ShapeSvgProps) {
  const isLabel = s.kind === 'label'
  return (
    <g {...rest}>
      <rect
        x={s.x}
        y={s.y}
        width={s.w}
        height={s.h}
        rx={6}
        fill={isLabel ? 'transparent' : s.color}
        fillOpacity={isLabel ? 0 : 0.18}
        stroke={selected ? 'var(--foreground)' : isLabel ? 'none' : s.color}
        strokeWidth={selected ? 2.5 : 1.5}
        strokeDasharray={selected ? undefined : '6 4'}
      />
      {s.label && (
        <text
          x={s.x + s.w / 2}
          y={s.y + s.h / 2}
          dominantBaseline='central'
          textAnchor='middle'
          fontSize={Math.max(10, Math.min(s.h * 0.45, 28))}
          fontWeight={600}
          letterSpacing={isLabel ? 6 : 0}
          fill={s.color}
          pointerEvents='none'
          style={{ userSelect: 'none' }}
        >
          {s.label}
        </text>
      )}
    </g>
  )
}
