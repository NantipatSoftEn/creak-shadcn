export type BulkRowOptions = {
  prefix: string
  start: number
  count: number
  digits: number
  zoneId: string | null
  x: number
  y: number
  w: number
  h: number
  gap: number
  direction: 'horizontal' | 'vertical'
}

export const defaultBulkRow: BulkRowOptions = {
  prefix: 'S',
  start: 1,
  count: 10,
  digits: 2,
  zoneId: null,
  x: 40,
  y: 40,
  w: 75,
  h: 45,
  gap: 10,
  direction: 'horizontal',
}

/** Build a row of tables like S01–S10, laid out side by side. */
export function buildRow(o: BulkRowOptions) {
  return Array.from({ length: Math.max(0, o.count) }, (_, i) => {
    const horiz = o.direction === 'horizontal'
    return {
      code: `${o.prefix}${String(o.start + i).padStart(o.digits, '0')}`,
      zone_id: o.zoneId,
      x: o.x + (horiz ? i * (o.w + o.gap) : 0),
      y: o.y + (horiz ? 0 : i * (o.h + o.gap)),
      w: o.w,
      h: o.h,
    }
  })
}

/** Next free number for a prefix, e.g. existing S01..S12 -> 13. */
export function nextNumber(codes: string[], prefix: string) {
  const re = new RegExp(
    `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`
  )
  let max = 0
  for (const c of codes) {
    const m = re.exec(c)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return max + 1
}
