import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlignHorizontalJustifyStart,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalJustifyStart,
  Ban,
  CircleCheck,
  Copy,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { StatusBadge } from '../components/status-badge'
import { qk, setTablesSaleStatus } from '../data/api'
import { baht, tablePrice, tableStatusLabel } from '../data/constants'
import type { BoothTable, LayoutShape, Zone } from '../data/types'
import { isTemp } from './use-layout-draft'

type Patch = Partial<BoothTable & LayoutShape>

type Props = {
  className?: string
  zones: Zone[]
  tables: BoothTable[]
  shapes: LayoutShape[]
  allCodes: string[]
  onPatch: (fn: (item: BoothTable | LayoutShape) => Patch) => void
  onDelete: () => void
  onDuplicate: () => void
  canvas: {
    width: number
    height: number
    hasBackground: boolean
    bgOpacity: number
    setBgOpacity: (v: number) => void
    setCanvas: (p: {
      canvas_width?: number
      canvas_height?: number
      floorplan_url?: string | null
    }) => void
  }
  stats: { tables: number; shapes: number }
}

export function PropertiesPanel(props: Props) {
  const { tables, shapes, className } = props
  const n = tables.length + shapes.length
  return (
    <aside
      className={cn(
        'grid content-start gap-4 overflow-y-auto rounded-md border bg-card p-3 text-sm lg:max-h-[calc(100svh-15rem)]',
        className
      )}
    >
      {n === 0 && <CanvasProps {...props} />}
      {n === 1 && tables.length === 1 && (
        <TableProps {...props} t={tables[0]} />
      )}
      {n === 1 && shapes.length === 1 && (
        <ShapeProps {...props} s={shapes[0]} />
      )}
      {n > 1 && <MultiProps {...props} />}
    </aside>
  )
}

const num = (v: string) => (v === '' ? 0 : Number(v))

function Num({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (v: number) => void
}) {
  return (
    <div className='grid gap-1'>
      <Label className='text-xs text-muted-foreground'>{label}</Label>
      <Input
        type='number'
        className='h-8'
        value={Math.round(value)}
        onChange={(e) => onChange(num(e.target.value))}
      />
    </div>
  )
}

function Geometry({
  item,
  onPatch,
}: {
  item: { x: number; y: number; w: number; h: number }
  onPatch: Props['onPatch']
}) {
  return (
    <div className='grid grid-cols-2 gap-2'>
      <Num label='X' value={item.x} onChange={(x) => onPatch(() => ({ x }))} />
      <Num label='Y' value={item.y} onChange={(y) => onPatch(() => ({ y }))} />
      <Num
        label='กว้าง'
        value={item.w}
        onChange={(w) => onPatch(() => ({ w: Math.max(5, w) }))}
      />
      <Num
        label='สูง'
        value={item.h}
        onChange={(h) => onPatch(() => ({ h: Math.max(5, h) }))}
      />
    </div>
  )
}

function ZoneSelect({
  zones,
  value,
  onChange,
}: {
  zones: Zone[]
  value: string | null | undefined
  onChange: (id: string | null) => void
}) {
  return (
    <Select
      value={value ?? (value === undefined ? undefined : 'none')}
      onValueChange={(v) => onChange(v === 'none' ? null : v)}
    >
      <SelectTrigger className='h-8 w-full'>
        <SelectValue placeholder='เลือกโซน' />
      </SelectTrigger>
      <SelectContent>
        {zones.map((z) => (
          <SelectItem key={z.id} value={z.id}>
            <span
              className='size-3 rounded-sm'
              style={{ background: z.color }}
            />
            {z.name}
          </SelectItem>
        ))}
        <SelectItem value='none'>ไม่มีโซน</SelectItem>
      </SelectContent>
    </Select>
  )
}

function SaleButtons({ tables }: { tables: BoothTable[] }) {
  const qc = useQueryClient()
  const saved = tables.filter((t) => !isTemp(t.id))
  if (!saved.length) return null
  const run = async (status: 'available' | 'blocked') => {
    try {
      const done = await setTablesSaleStatus(
        saved.map((t) => t.id),
        status
      )
      qc.invalidateQueries({ queryKey: qk.tables(saved[0].event_id) })
      toast.success(
        `${status === 'blocked' ? 'ปิดขาย' : 'เปิดขาย'} ${done.length} โต๊ะ`
      )
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  return (
    <div className='grid grid-cols-2 gap-2'>
      <Button size='sm' variant='outline' onClick={() => run('blocked')}>
        <Ban /> ปิดไม่ขาย
      </Button>
      <Button size='sm' variant='outline' onClick={() => run('available')}>
        <CircleCheck /> เปิดขาย
      </Button>
    </div>
  )
}

function TableProps({
  t,
  zones,
  allCodes,
  onPatch,
  onDelete,
  onDuplicate,
}: Props & { t: BoothTable }) {
  const [code, setCode] = useState(t.code)
  const [lastId, setLastId] = useState(t.id)
  if (lastId !== t.id) {
    setLastId(t.id)
    setCode(t.code)
  }
  const dup = code !== t.code && allCodes.includes(code.trim().toUpperCase())
  return (
    <>
      <div className='flex items-center justify-between gap-2'>
        <h3 className='text-base font-semibold'>โต๊ะ {t.code}</h3>
        <StatusBadge status={t.status} label={tableStatusLabel[t.status]} />
      </div>
      <div className='grid gap-1'>
        <Label className='text-xs text-muted-foreground'>รหัสโต๊ะ</Label>
        <Input
          className='h-8'
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onBlur={() => {
            const c = code.trim().toUpperCase()
            if (!c || dup) return setCode(t.code)
            if (c !== t.code) onPatch(() => ({ code: c }))
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          aria-invalid={dup}
        />
        {dup && <p className='text-xs text-destructive'>รหัสนี้มีแล้ว</p>}
      </div>
      <div className='grid gap-1'>
        <Label className='text-xs text-muted-foreground'>โซน</Label>
        <ZoneSelect
          zones={zones}
          value={t.zone_id}
          onChange={(zone_id) => onPatch(() => ({ zone_id }))}
        />
      </div>
      <div className='grid gap-1'>
        <Label className='text-xs text-muted-foreground'>
          ราคาพิเศษ (ว่าง = ราคาโซน{' '}
          {baht(zones.find((z) => z.id === t.zone_id)?.price)})
        </Label>
        <Input
          type='number'
          className='h-8'
          min={0}
          value={t.price_override ?? ''}
          onChange={(e) =>
            onPatch(() => ({
              price_override:
                e.target.value === '' ? null : Number(e.target.value),
            }))
          }
        />
        <p className='text-xs text-muted-foreground'>
          ราคาที่ใช้: <b>{baht(tablePrice(t, zones))}</b>
        </p>
      </div>
      <Geometry item={t} onPatch={onPatch} />
      <SaleButtons tables={[t]} />
      <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
    </>
  )
}

function ShapeProps({
  s,
  onPatch,
  onDelete,
  onDuplicate,
}: Props & { s: LayoutShape }) {
  return (
    <>
      <h3 className='text-base font-semibold'>
        {s.kind === 'label' ? 'ข้อความ' : 'กรอบ / สิ่งของบนผัง'}
      </h3>
      <p className='text-xs text-muted-foreground'>
        ใช้ทำป้ายทางเดิน เวที สปอนเซอร์ ฯลฯ ลูกค้ากดจองไม่ได้
      </p>
      <div className='grid gap-1'>
        <Label className='text-xs text-muted-foreground'>ข้อความ</Label>
        <Input
          className='h-8'
          value={s.label ?? ''}
          onChange={(e) => onPatch(() => ({ label: e.target.value }))}
        />
      </div>
      <div className='grid grid-cols-2 gap-2'>
        <div className='grid gap-1'>
          <Label className='text-xs text-muted-foreground'>แบบ</Label>
          <Select
            value={s.kind}
            onValueChange={(v) =>
              onPatch(() => ({ kind: v as LayoutShape['kind'] }))
            }
          >
            <SelectTrigger className='h-8 w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='rect'>กรอบ</SelectItem>
              <SelectItem value='label'>ข้อความ</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='grid gap-1'>
          <Label className='text-xs text-muted-foreground'>สี</Label>
          <Input
            type='color'
            className='h-8 p-1'
            value={s.color}
            onChange={(e) => onPatch(() => ({ color: e.target.value }))}
          />
        </div>
      </div>
      <Geometry item={s} onPatch={onPatch} />
      <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
    </>
  )
}

function MultiProps({
  tables,
  shapes,
  zones,
  onPatch,
  onDelete,
  onDuplicate,
}: Props) {
  const items = [...tables, ...shapes]
  const minX = Math.min(...items.map((i) => i.x))
  const minY = Math.min(...items.map((i) => i.y))
  const [gap, setGap] = useState(10)
  const zoneIds = new Set(tables.map((t) => t.zone_id))
  const total = tables.reduce((s, t) => s + tablePrice(t, zones), 0)

  // distribute keeps the order on screen and puts `gap` between neighbours
  const distribute = (axis: 'x' | 'y') => {
    const sorted = [...items].sort((a, b) => a[axis] - b[axis])
    const pos = new Map<string, number>()
    let cur = sorted[0][axis]
    for (const it of sorted) {
      pos.set(it.id, cur)
      cur += (axis === 'x' ? it.w : it.h) + gap
    }
    onPatch((it) => ({ [axis]: pos.get(it.id) }))
  }

  return (
    <>
      <h3 className='text-base font-semibold'>เลือก {items.length} ชิ้น</h3>
      {tables.length > 0 && (
        <p className='text-xs text-muted-foreground'>
          โต๊ะ {tables.length} ตัว · รวม {baht(total)}
        </p>
      )}
      {tables.length > 0 && (
        <div className='grid gap-1'>
          <Label className='text-xs text-muted-foreground'>ย้ายไปโซน</Label>
          <ZoneSelect
            zones={zones}
            value={zoneIds.size === 1 ? [...zoneIds][0] : undefined}
            onChange={(zone_id) =>
              onPatch((it) => ('code' in it ? { zone_id } : {}))
            }
          />
        </div>
      )}
      <div className='grid gap-1'>
        <Label className='text-xs text-muted-foreground'>จัดเรียง</Label>
        <div className='grid grid-cols-4 gap-1'>
          <Button
            size='icon'
            variant='outline'
            className='h-8 w-full'
            title='ชิดซ้าย'
            onClick={() => onPatch(() => ({ x: minX }))}
          >
            <AlignStartVertical />
          </Button>
          <Button
            size='icon'
            variant='outline'
            className='h-8 w-full'
            title='ชิดบน'
            onClick={() => onPatch(() => ({ y: minY }))}
          >
            <AlignStartHorizontal />
          </Button>
          <Button
            size='icon'
            variant='outline'
            className='h-8 w-full'
            title='เว้นระยะเท่ากันแนวนอน'
            onClick={() => distribute('x')}
          >
            <AlignHorizontalJustifyStart />
          </Button>
          <Button
            size='icon'
            variant='outline'
            className='h-8 w-full'
            title='เว้นระยะเท่ากันแนวตั้ง'
            onClick={() => distribute('y')}
          >
            <AlignVerticalJustifyStart />
          </Button>
        </div>
        <div className='flex items-center gap-2'>
          <Label className='text-xs text-muted-foreground'>ระยะห่าง</Label>
          <Input
            type='number'
            className='h-8'
            value={gap}
            onChange={(e) => setGap(num(e.target.value))}
          />
        </div>
      </div>
      <div className='grid grid-cols-2 gap-2'>
        <Num
          label='กว้างทั้งหมด'
          value={items[0].w}
          onChange={(w) => onPatch(() => ({ w: Math.max(5, w) }))}
        />
        <Num
          label='สูงทั้งหมด'
          value={items[0].h}
          onChange={(h) => onPatch(() => ({ h: Math.max(5, h) }))}
        />
      </div>
      {tables.length > 0 && <SaleButtons tables={tables} />}
      <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
    </>
  )
}

function Actions({
  onDelete,
  onDuplicate,
}: {
  onDelete: () => void
  onDuplicate: () => void
}) {
  return (
    <div className='grid grid-cols-2 gap-2 border-t pt-3'>
      <Button size='sm' variant='outline' onClick={onDuplicate}>
        <Copy /> ทำสำเนา
      </Button>
      <Button size='sm' variant='destructive' onClick={onDelete}>
        <Trash2 /> ลบ
      </Button>
    </div>
  )
}

function CanvasProps({ canvas, stats }: Props) {
  const [w, setW] = useState(canvas.width)
  const [h, setH] = useState(canvas.height)
  return (
    <>
      <h3 className='text-base font-semibold'>ผังทั้งหมด</h3>
      <p className='text-xs text-muted-foreground'>
        {stats.tables} โต๊ะ · {stats.shapes} กรอบ/ข้อความ · คลิกโต๊ะเพื่อแก้ไข
      </p>
      <div className='grid grid-cols-2 gap-2'>
        <Num label='ความกว้างผัง' value={w} onChange={setW} />
        <Num label='ความสูงผัง' value={h} onChange={setH} />
      </div>
      <Button
        size='sm'
        variant='outline'
        disabled={w === canvas.width && h === canvas.height}
        onClick={() =>
          canvas.setCanvas({
            canvas_width: Math.max(200, w),
            canvas_height: Math.max(200, h),
          })
        }
      >
        ใช้ขนาดนี้
      </Button>
      {canvas.hasBackground && (
        <div className='grid gap-2 border-t pt-3'>
          <Label className='text-xs text-muted-foreground'>
            ความเข้มรูปพื้นหลัง {Math.round(canvas.bgOpacity * 100)}%
          </Label>
          <input
            type='range'
            min={0}
            max={1}
            step={0.05}
            value={canvas.bgOpacity}
            onChange={(e) => canvas.setBgOpacity(Number(e.target.value))}
          />
          <Button
            size='sm'
            variant='ghost'
            onClick={() => canvas.setCanvas({ floorplan_url: null })}
          >
            เอารูปพื้นหลังออก
          </Button>
        </div>
      )}
      <div className='grid gap-1 border-t pt-3 text-xs text-muted-foreground'>
        <p className='font-medium text-foreground'>วิธีใช้เร็วๆ</p>
        <p>1. อัปโหลดรูปผังเป็นพื้นหลัง</p>
        <p>2. กด “ทั้งแถว” เพื่อสร้าง S01–S10 แล้วลากวางทับรูป</p>
        <p>3. เลือกหลายตัวแล้วใช้ปุ่มจัดเรียงให้ตรงกัน</p>
        <p>4. กดบันทึกผัง</p>
      </div>
    </>
  )
}
