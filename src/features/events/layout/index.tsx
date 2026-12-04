import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, getRouteApi, useBlocker } from '@tanstack/react-router'
import {
  ArrowLeft,
  Copy,
  Grid3x3,
  ImageUp,
  Maximize,
  Plus,
  Redo2,
  Rows3,
  Save,
  Square,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { AdminPage } from '../components/admin-page'
import { nextNumber } from '../components/bulk-row'
import { BulkRowDialog } from '../components/bulk-row-dialog'
import { StatusBadge } from '../components/status-badge'
import {
  saveLayout,
  uploadFloorplan,
  useEvent,
  useSaveEvent,
  useShapes,
  useTables,
  useTablesRealtime,
  useZones,
} from '../data/api'
import { eventStatusLabel } from '../data/constants'
import type { BoothTable, LayoutShape } from '../data/types'
import { CopyLayoutDialog } from './copy-layout-dialog'
import { PropertiesPanel } from './properties-panel'
import { ShapeSvg, TableSvg } from './svg-items'
import {
  type Draft,
  type SelKey,
  isTemp,
  tempId,
  useLayoutDraft,
} from './use-layout-draft'

const route = getRouteApi('/admin/_authenticated/events/$eventId/layout')

type DragState =
  | {
      mode: 'move'
      start: DOMPoint
      anchor: SelKey
      orig: Map<SelKey, { x: number; y: number }>
      moved: boolean
      clickSelect: SelKey | null
    }
  | {
      mode: 'resize'
      key: SelKey
      start: DOMPoint
      orig: { w: number; h: number }
    }
  | {
      mode: 'marquee'
      start: DOMPoint
      cur: DOMPoint
      base: Set<SelKey>
    }

const prefixOf = (code: string) => code.replace(/\d+$/, '')

function getItem(d: Draft, k: SelKey) {
  return k.startsWith('t:')
    ? d.tables.find((t) => t.id === k.slice(2))
    : d.shapes.find((s) => s.id === k.slice(2))
}

function patchItems(
  d: Draft,
  keys: Iterable<SelKey>,
  fn: (
    item: BoothTable | LayoutShape,
    k: SelKey
  ) => Partial<BoothTable & LayoutShape>
): Draft {
  const ks = new Set(keys)
  return {
    tables: d.tables.map((t) =>
      ks.has(`t:${t.id}`) ? { ...t, ...fn(t, `t:${t.id}`) } : t
    ),
    shapes: d.shapes.map((s) =>
      ks.has(`s:${s.id}`) ? ({ ...s, ...fn(s, `s:${s.id}`) } as LayoutShape) : s
    ),
  }
}

export function LayoutEditor() {
  const { eventId } = route.useParams()
  const { data: event } = useEvent(eventId)
  const { data: zones = [] } = useZones(eventId)
  const tablesQ = useTables(eventId)
  const shapesQ = useShapes(eventId)
  const saveEvent = useSaveEvent()
  useTablesRealtime(eventId)

  const { draft, update, checkpoint, undo, redo, reset, diff } = useLayoutDraft(
    tablesQ.data,
    shapesQ.data
  )

  const [sel, setSel] = useState<Set<SelKey>>(new Set())
  const [zoom, setZoom] = useState(0.7)
  const [snap, setSnap] = useState(true)
  const [grid] = useState(5)
  const [showStatus, setShowStatus] = useState(true)
  const [bgOpacity, setBgOpacity] = useState(0.45)
  const [activeZone, setActiveZone] = useState<string | null>(null)
  const [bulkOrigin, setBulkOrigin] = useState<{ x: number; y: number } | null>(
    null
  )
  const [copyOpen, setCopyOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [drag, setDrag] = useState<DragState | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const W = event?.canvas_width ?? 1200
  const H = event?.canvas_height ?? 800
  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones])
  const curZone =
    (activeZone && zoneById.get(activeZone)) || zones[0] || undefined
  const dirty = (diff?.count ?? 0) > 0

  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: () => dirty,
    withResolver: true,
  })

  const snapV = useCallback(
    (v: number) => (snap ? Math.round(v / grid) * grid : Math.round(v)),
    [snap, grid]
  )

  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM()!.inverse()
    )
  }

  // ------------------------------------------------------------ pointer
  const onItemDown = (e: React.PointerEvent, k: SelKey) => {
    if (e.button !== 0 || !draft) return
    e.stopPropagation()
    let next = new Set(sel)
    let clickSelect: SelKey | null = null
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      if (next.has(k)) next.delete(k)
      else next.add(k)
    } else if (!next.has(k)) {
      next = new Set([k])
    } else {
      clickSelect = k // already selected: a click without drag selects only it
    }
    setSel(next)
    if (!next.has(k)) return
    const orig = new Map<SelKey, { x: number; y: number }>()
    for (const key of next) {
      const it = getItem(draft, key)
      if (it) orig.set(key, { x: it.x, y: it.y })
    }
    svgRef.current?.setPointerCapture(e.pointerId)
    setDrag({
      mode: 'move',
      start: toCanvas(e),
      anchor: k,
      orig,
      moved: false,
      clickSelect,
    })
  }

  const onResizeDown = (e: React.PointerEvent, k: SelKey) => {
    if (!draft) return
    e.stopPropagation()
    const it = getItem(draft, k)
    if (!it) return
    checkpoint()
    svgRef.current?.setPointerCapture(e.pointerId)
    setDrag({
      mode: 'resize',
      key: k,
      start: toCanvas(e),
      orig: { w: it.w, h: it.h },
    })
  }

  const onBgDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const p = toCanvas(e)
    const base = e.shiftKey ? new Set(sel) : new Set<SelKey>()
    setSel(base)
    svgRef.current?.setPointerCapture(e.pointerId)
    setDrag({ mode: 'marquee', start: p, cur: p, base })
  }

  const onMove = (e: React.PointerEvent) => {
    if (!drag || !draft) return
    const p = toCanvas(e)
    if (drag.mode === 'move') {
      const dx = p.x - drag.start.x
      const dy = p.y - drag.start.y
      if (!drag.moved && Math.hypot(dx, dy) * zoom < 3) return
      if (!drag.moved) {
        checkpoint()
        setDrag({ ...drag, moved: true })
      }
      const a = drag.orig.get(drag.anchor)!
      const ndx = snapV(a.x + dx) - a.x
      const ndy = snapV(a.y + dy) - a.y
      update(
        (d) =>
          patchItems(d, drag.orig.keys(), (_it, k) => {
            const o = drag.orig.get(k)!
            return { x: o.x + ndx, y: o.y + ndy }
          }),
        false
      )
    } else if (drag.mode === 'resize') {
      const w = Math.max(10, snapV(drag.orig.w + p.x - drag.start.x))
      const h = Math.max(10, snapV(drag.orig.h + p.y - drag.start.y))
      update((d) => patchItems(d, [drag.key], () => ({ w, h })), false)
    } else {
      setDrag({ ...drag, cur: p })
      const x1 = Math.min(drag.start.x, p.x)
      const x2 = Math.max(drag.start.x, p.x)
      const y1 = Math.min(drag.start.y, p.y)
      const y2 = Math.max(drag.start.y, p.y)
      const hit = (it: { x: number; y: number; w: number; h: number }) =>
        it.x < x2 && it.x + it.w > x1 && it.y < y2 && it.y + it.h > y1
      const next = new Set(drag.base)
      draft.tables.forEach((t) => hit(t) && next.add(`t:${t.id}`))
      draft.shapes.forEach((s) => hit(s) && next.add(`s:${s.id}`))
      setSel(next)
    }
  }

  const onUp = (e: React.PointerEvent) => {
    if (drag?.mode === 'move' && !drag.moved && drag.clickSelect)
      setSel(new Set([drag.clickSelect]))
    svgRef.current?.releasePointerCapture?.(e.pointerId)
    setDrag(null)
  }

  // ------------------------------------------------------------ actions
  const viewCenter = () => {
    const el = scrollRef.current
    if (!el) return { x: 40, y: 40 }
    return {
      x: snapV((el.scrollLeft + el.clientWidth / 2) / zoom),
      y: snapV((el.scrollTop + el.clientHeight / 2) / zoom),
    }
  }

  const addTable = () => {
    if (!draft) return
    const prefix = curZone?.prefix || 'T'
    const code = `${prefix}${String(
      nextNumber(
        draft.tables.map((t) => t.code),
        prefix
      )
    ).padStart(2, '0')}`
    const c = viewCenter()
    const t: BoothTable = {
      id: tempId(),
      event_id: eventId,
      zone_id: curZone?.id ?? null,
      code,
      price_override: null,
      x: c.x,
      y: c.y,
      w: 75,
      h: 45,
      rotation: 0,
      status: 'available',
      held_until: null,
      note: null,
    }
    update((d) => ({ ...d, tables: [...d.tables, t] }))
    setSel(new Set<SelKey>([`t:${t.id}`]))
  }

  const addShape = (kind: 'rect' | 'label') => {
    const c = viewCenter()
    const s: LayoutShape = {
      id: tempId(),
      event_id: eventId,
      kind,
      label: kind === 'label' ? 'WALKWAY' : 'โซน',
      color: kind === 'label' ? '#94a3b8' : '#3949ab',
      x: c.x,
      y: c.y,
      w: kind === 'label' ? 300 : 200,
      h: kind === 'label' ? 30 : 80,
    }
    update((d) => ({ ...d, shapes: [...d.shapes, s] }))
    setSel(new Set<SelKey>([`s:${s.id}`]))
  }

  const deleteSelected = useCallback(() => {
    if (!draft || !sel.size) return
    const locked = draft.tables.filter(
      (t) =>
        sel.has(`t:${t.id}`) && (t.status === 'held' || t.status === 'booked')
    )
    if (locked.length) {
      toast.error(
        `ลบไม่ได้: ${locked.map((t) => t.code).join(', ')} มีการจองอยู่`
      )
      return
    }
    update((d) => ({
      tables: d.tables.filter((t) => !sel.has(`t:${t.id}`)),
      shapes: d.shapes.filter((s) => !sel.has(`s:${s.id}`)),
    }))
    setSel(new Set())
  }, [draft, sel, update])

  const duplicateSelected = useCallback(() => {
    if (!draft || !sel.size) return
    const codes = draft.tables.map((t) => t.code)
    const newKeys = new Set<SelKey>()
    const tables = draft.tables
      .filter((t) => sel.has(`t:${t.id}`))
      .map((t) => {
        const prefix = prefixOf(t.code)
        const code = `${prefix}${String(nextNumber(codes, prefix)).padStart(2, '0')}`
        codes.push(code)
        const id = tempId()
        newKeys.add(`t:${id}`)
        return {
          ...t,
          id,
          code,
          x: t.x + 20,
          y: t.y + 20,
          status: 'available' as const,
          held_until: null,
        }
      })
    const shapes = draft.shapes
      .filter((s) => sel.has(`s:${s.id}`))
      .map((s) => {
        const id = tempId()
        newKeys.add(`s:${id}`)
        return { ...s, id, x: s.x + 20, y: s.y + 20 }
      })
    update((d) => ({
      tables: [...d.tables, ...tables],
      shapes: [...d.shapes, ...shapes],
    }))
    setSel(newKeys)
  }, [draft, sel, update])

  const nudge = useCallback(
    (dx: number, dy: number) => {
      if (!sel.size) return
      update((d) =>
        patchItems(d, sel, (it) => ({ x: it.x + dx, y: it.y + dy }))
      )
    },
    [sel, update]
  )

  const save = useCallback(async () => {
    if (!draft || !diff || !diff.count) return
    const seen = new Map<string, number>()
    draft.tables.forEach((t) => seen.set(t.code, (seen.get(t.code) ?? 0) + 1))
    const dup = [...seen].filter(([, n]) => n > 1).map(([c]) => c)
    if (dup.length) {
      toast.error(`รหัสโต๊ะซ้ำ: ${dup.join(', ')}`)
      return
    }
    setSaving(true)
    try {
      await saveLayout(eventId, {
        newTables: diff.newTables,
        changedTables: diff.changedTables,
        deletedTables: diff.deletedTables,
        shapes: diff.shapesChanged ? draft.shapes : null,
      })
      await Promise.all([tablesQ.refetch(), shapesQ.refetch()])
      // keep selection on rows that still exist (temp ids are replaced)
      setSel((s) => new Set([...s].filter((k) => !isTemp(k.slice(2)))))
      reset()
      toast.success('บันทึกผังแล้ว')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }, [draft, diff, eventId, tablesQ, shapesQ, reset])

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.target as HTMLElement)?.isContentEditable) return
      const mod = e.ctrlKey || e.metaKey
      const step = e.shiftKey ? 10 : 1
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        duplicateSelected()
      } else if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        if (draft)
          setSel(
            new Set<SelKey>([
              ...draft.tables.map((t) => `t:${t.id}` as const),
              ...draft.shapes.map((s) => `s:${s.id}` as const),
            ])
          )
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        deleteSelected()
      } else if (e.key === 'Escape') setSel(new Set())
      else {
        const arrows: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, -step],
          ArrowDown: [0, step],
        }
        const d = arrows[e.key]
        if (d) {
          e.preventDefault()
          nudge(d[0], d[1])
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, undo, redo, duplicateSelected, deleteSelected, nudge, draft])

  // ctrl/cmd + wheel zooms the canvas
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setZoom((z) =>
        Math.min(
          3,
          Math.max(0.2, +(z * Math.exp(-e.deltaY * 0.002)).toFixed(3))
        )
      )
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [draft])

  const fit = () => {
    const el = scrollRef.current
    if (!el) return
    setZoom(
      Math.max(
        0.2,
        Math.min((el.clientWidth - 16) / W, (el.clientHeight - 16) / H)
      )
    )
  }

  // ------------------------------------------------------------ background
  const onUpload = async (file: File) => {
    if (!event) return
    try {
      toast.loading('กำลังอัปโหลดผัง…', { id: 'fp' })
      const url = await uploadFloorplan(event.id, file)
      const dims = await new Promise<{ w: number; h: number }>((res) => {
        const img = new Image()
        img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight })
        img.onerror = () => res({ w: W, h: H })
        img.src = url
      })
      // an empty plan takes the picture's proportions; an existing one keeps its size
      const empty = !draft?.tables.length && !draft?.shapes.length
      const scale = Math.min(1, 1600 / dims.w)
      await saveEvent.mutateAsync({
        id: event.id,
        name: event.name,
        slug: event.slug,
        floorplan_url: url,
        ...(empty && {
          canvas_width: Math.round(dims.w * scale),
          canvas_height: Math.round(dims.h * scale),
        }),
      })
      toast.success('ตั้งรูปผังเป็นพื้นหลังแล้ว', { id: 'fp' })
    } catch (err) {
      toast.error((err as Error).message, { id: 'fp' })
    }
  }

  const setCanvas = (patch: {
    canvas_width?: number
    canvas_height?: number
    floorplan_url?: string | null
  }) =>
    event &&
    saveEvent.mutate({
      id: event.id,
      name: event.name,
      slug: event.slug,
      ...patch,
    })

  if (!draft || !event) {
    return (
      <AdminPage title='ตัวแก้ผัง' fluid>
        <Skeleton className='h-[60vh]' />
      </AdminPage>
    )
  }

  const selTables = draft.tables.filter((t) => sel.has(`t:${t.id}`))
  const selShapes = draft.shapes.filter((s) => sel.has(`s:${s.id}`))
  const single = sel.size === 1 ? [...sel][0] : null
  const singleItem = single ? getItem(draft, single) : null
  const marquee =
    drag?.mode === 'marquee'
      ? {
          x: Math.min(drag.start.x, drag.cur.x),
          y: Math.min(drag.start.y, drag.cur.y),
          w: Math.abs(drag.cur.x - drag.start.x),
          h: Math.abs(drag.cur.y - drag.start.y),
        }
      : null

  return (
    <AdminPage
      fluid
      title={
        <span className='flex items-center gap-3'>
          <Button asChild variant='ghost' size='icon' className='-ms-2'>
            <Link
              to='/admin/events/$eventId'
              params={{ eventId }}
              aria-label='กลับ'
            >
              <ArrowLeft />
            </Link>
          </Button>
          ผัง {event.name}
          <StatusBadge
            status={event.status}
            label={eventStatusLabel[event.status]}
          />
        </span>
      }
      desc='ลากเพื่อย้าย · Shift+คลิกหรือลากกรอบเพื่อเลือกหลายตัว · ลูกศรขยับทีละนิด · Ctrl+D ทำสำเนา · Delete ลบ · Ctrl+S บันทึก'
      actions={
        <>
          <span className='text-sm text-muted-foreground'>
            {dirty ? `ยังไม่บันทึก ${diff?.count} รายการ` : 'บันทึกแล้ว'}
          </span>
          <Button onClick={save} disabled={!dirty || saving}>
            <Save /> {saving ? 'กำลังบันทึก…' : 'บันทึกผัง'}
          </Button>
        </>
      }
    >
      {/* toolbar */}
      <div className='flex flex-wrap items-center gap-1.5 rounded-md border bg-card p-1.5'>
        <Tool label='เลิกทำ (Ctrl+Z)' onClick={undo}>
          <Undo2 />
        </Tool>
        <Tool label='ทำซ้ำ (Ctrl+Shift+Z)' onClick={redo}>
          <Redo2 />
        </Tool>
        <Sep />
        <Button size='sm' onClick={addTable}>
          <Plus /> โต๊ะ
        </Button>
        <Button
          size='sm'
          variant='outline'
          onClick={() => setBulkOrigin(viewCenter())}
        >
          <Rows3 /> ทั้งแถว
        </Button>
        <Tool label='เพิ่มกรอบโซน/สิ่งของ' onClick={() => addShape('rect')}>
          <Square />
        </Tool>
        <Tool label='เพิ่มข้อความ' onClick={() => addShape('label')}>
          <Type />
        </Tool>
        <Tool
          label='ทำสำเนาที่เลือก (Ctrl+D)'
          onClick={duplicateSelected}
          disabled={!sel.size}
        >
          <Copy />
        </Tool>
        <Sep />
        <Tool
          label='ซูมออก'
          onClick={() => setZoom((z) => Math.max(0.2, z / 1.25))}
        >
          <ZoomOut />
        </Tool>
        <span className='w-12 text-center text-sm tabular-nums'>
          {Math.round(zoom * 100)}%
        </span>
        <Tool
          label='ซูมเข้า'
          onClick={() => setZoom((z) => Math.min(3, z * 1.25))}
        >
          <ZoomIn />
        </Tool>
        <Tool label='พอดีจอ' onClick={fit}>
          <Maximize />
        </Tool>
        <Sep />
        <label className='flex items-center gap-1.5 text-sm'>
          <Grid3x3 className='size-4' />
          <Switch checked={snap} onCheckedChange={setSnap} />
          จัดชิดกริด
        </label>
        <label className='flex items-center gap-1.5 text-sm'>
          <Switch checked={showStatus} onCheckedChange={setShowStatus} />
          แสดงสถานะจอง
        </label>
        <Sep />
        <input
          ref={fileRef}
          type='file'
          accept='image/*'
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onUpload(f)
            e.target.value = ''
          }}
        />
        <Button
          size='sm'
          variant='outline'
          onClick={() => fileRef.current?.click()}
        >
          <ImageUp /> รูปผังพื้นหลัง
        </Button>
        <Button size='sm' variant='outline' onClick={() => setCopyOpen(true)}>
          <Copy /> คัดลอกผังจากงานอื่น
        </Button>
      </div>

      <div className='flex min-h-0 flex-1 flex-col gap-3 lg:flex-row'>
        {/* zones palette */}
        <div className='flex shrink-0 flex-wrap gap-1.5 lg:w-44 lg:flex-col'>
          <p className='hidden text-xs font-medium text-muted-foreground lg:block'>
            โซนสำหรับโต๊ะใหม่
          </p>
          {zones.map((z) => {
            const n = draft.tables.filter((t) => t.zone_id === z.id).length
            return (
              <button
                key={z.id}
                type='button'
                onClick={() => setActiveZone(z.id)}
                className={cn(
                  'flex items-center gap-2 rounded-md border px-2 py-1.5 text-start text-sm',
                  curZone?.id === z.id &&
                    'border-foreground ring-1 ring-foreground'
                )}
              >
                <span
                  className='size-4 shrink-0 rounded'
                  style={{ background: z.color }}
                />
                <span className='flex-1 truncate'>{z.name}</span>
                <span className='text-xs text-muted-foreground tabular-nums'>
                  {n}
                </span>
              </button>
            )
          })}
          {zones.length === 0 && (
            <p className='text-sm text-muted-foreground'>
              ยังไม่มีโซน{' '}
              <Link
                to='/admin/events/$eventId'
                params={{ eventId }}
                search={{ tab: 'zones' }}
                className='underline'
              >
                เพิ่มโซน
              </Link>
            </p>
          )}
        </div>

        {/* canvas */}
        <div
          ref={scrollRef}
          className='relative h-[65vh] min-w-0 flex-1 overflow-auto rounded-md border bg-muted/40 lg:h-[calc(100svh-15rem)]'
        >
          <svg
            ref={svgRef}
            width={W * zoom}
            height={H * zoom}
            viewBox={`0 0 ${W} ${H}`}
            className='block touch-none select-none'
            onPointerDown={onBgDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <defs>
              <pattern
                id='grid'
                width={grid * 4}
                height={grid * 4}
                patternUnits='userSpaceOnUse'
              >
                <path
                  d={`M${grid * 4} 0H0V${grid * 4}`}
                  fill='none'
                  stroke='var(--border)'
                  strokeWidth={1}
                />
              </pattern>
            </defs>
            <rect width={W} height={H} className='fill-background' />
            {event.floorplan_url && (
              <image
                href={event.floorplan_url}
                width={W}
                height={H}
                preserveAspectRatio='xMidYMid meet'
                opacity={bgOpacity}
                pointerEvents='none'
              />
            )}
            {snap && (
              <rect
                width={W}
                height={H}
                fill='url(#grid)'
                pointerEvents='none'
              />
            )}
            {draft.shapes.map((s) => (
              <ShapeSvg
                key={s.id}
                shape={s}
                selected={sel.has(`s:${s.id}`)}
                onPointerDown={(e) => onItemDown(e, `s:${s.id}`)}
                style={{ cursor: 'move' }}
              />
            ))}
            {draft.tables.map((t) => (
              <TableSvg
                key={t.id}
                table={t}
                zone={t.zone_id ? zoneById.get(t.zone_id) : undefined}
                selected={sel.has(`t:${t.id}`)}
                showStatus={showStatus}
                onPointerDown={(e) => onItemDown(e, `t:${t.id}`)}
                style={{ cursor: 'move' }}
              >
                <title>{t.code}</title>
              </TableSvg>
            ))}
            {singleItem && single && (
              <rect
                x={singleItem.x + singleItem.w - 6 / zoom}
                y={singleItem.y + singleItem.h - 6 / zoom}
                width={12 / zoom}
                height={12 / zoom}
                rx={2 / zoom}
                className='fill-background stroke-foreground'
                strokeWidth={1.5 / zoom}
                style={{ cursor: 'nwse-resize' }}
                onPointerDown={(e) => onResizeDown(e, single)}
              />
            )}
            {marquee && (
              <rect
                {...{
                  x: marquee.x,
                  y: marquee.y,
                  width: marquee.w,
                  height: marquee.h,
                }}
                fill='var(--primary)'
                fillOpacity={0.08}
                stroke='var(--primary)'
                strokeDasharray='4 3'
                strokeWidth={1 / zoom}
                pointerEvents='none'
              />
            )}
          </svg>
        </div>

        {/* properties */}
        <PropertiesPanel
          className='shrink-0 lg:w-72'
          zones={zones}
          tables={selTables}
          shapes={selShapes}
          allCodes={draft.tables.map((t) => t.code)}
          onPatch={(fn) => update((d) => patchItems(d, sel, fn))}
          onDelete={deleteSelected}
          onDuplicate={duplicateSelected}
          canvas={{
            width: W,
            height: H,
            hasBackground: !!event.floorplan_url,
            bgOpacity,
            setBgOpacity,
            setCanvas,
          }}
          stats={{
            tables: draft.tables.length,
            shapes: draft.shapes.length,
          }}
        />
      </div>

      <BulkRowDialog
        open={!!bulkOrigin}
        onOpenChange={(o) => !o && setBulkOrigin(null)}
        zones={zones}
        existingCodes={draft.tables.map((t) => t.code)}
        origin={bulkOrigin ?? undefined}
        onCreate={(rows) => {
          const created = rows.map<BoothTable>((r) => ({
            ...r,
            id: tempId(),
            event_id: eventId,
            price_override: null,
            rotation: 0,
            status: 'available',
            held_until: null,
            note: null,
          }))
          update((d) => ({ ...d, tables: [...d.tables, ...created] }))
          setSel(new Set(created.map((t) => `t:${t.id}` as const)))
          toast.success(`เพิ่ม ${created.length} โต๊ะ (ยังไม่บันทึก)`)
        }}
      />
      <CopyLayoutDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        targetEventId={eventId}
        onCopied={async () => {
          await Promise.all([tablesQ.refetch(), shapesQ.refetch()])
          setSel(new Set())
          reset()
        }}
      />
      <ConfirmDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title='ยังไม่ได้บันทึกผัง'
        desc='ถ้าออกจากหน้านี้ การแก้ไขที่ยังไม่บันทึกจะหายไป'
        confirmText='ออกโดยไม่บันทึก'
        cancelBtnText='อยู่ต่อ'
        destructive
        handleConfirm={() => blocker.proceed?.()}
      />
    </AdminPage>
  )
}

function Tool({
  label,
  children,
  ...props
}: { label: string } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size='icon'
          variant='ghost'
          className='size-8'
          aria-label={label}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const Sep = () => <span className='mx-1 h-6 w-px bg-border' />
