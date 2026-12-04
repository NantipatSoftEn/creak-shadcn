import { useCallback, useMemo, useRef, useState } from 'react'
import type { BoothTable, LayoutShape } from '../data/types'

export type DraftTable = BoothTable
export type DraftShape = LayoutShape

export type Draft = { tables: DraftTable[]; shapes: DraftShape[] }

/** Selection keys look like "t:<id>" for tables and "s:<id>" for shapes. */
export type SelKey = `t:${string}` | `s:${string}`

let seq = 0
export const tempId = () => `new-${Date.now().toString(36)}-${seq++}`
export const isTemp = (id: string) => id.startsWith('new-')

const LAYOUT_FIELDS = [
  'zone_id',
  'code',
  'price_override',
  'x',
  'y',
  'w',
  'h',
  'rotation',
  'note',
] as const

function sameLayout(a: DraftTable, b: DraftTable) {
  return LAYOUT_FIELDS.every((k) => a[k] === b[k])
}
function sameShape(a: DraftShape, b: DraftShape) {
  return (['kind', 'label', 'color', 'x', 'y', 'w', 'h'] as const).every(
    (k) => a[k] === b[k]
  )
}

/**
 * Local, undoable copy of an event's tables and shapes. Nothing reaches the
 * database until the editor saves the diff.
 */
export function useLayoutDraft(
  serverTables: BoothTable[] | undefined,
  serverShapes: LayoutShape[] | undefined
) {
  // base = what the server had when editing started; draft = the edited copy
  const [state, setState] = useState<{ base: Draft; draft: Draft } | null>(null)
  const history = useRef<Draft[]>([])
  const future = useRef<Draft[]>([])

  // first load, or a reset after saving
  if (!state && serverTables && serverShapes) {
    const d = { tables: serverTables, shapes: serverShapes }
    setState({ base: d, draft: d })
  }

  /** Apply a change; pass record=false for continuous drags (call checkpoint once at start). */
  const update = useCallback((fn: (d: Draft) => Draft, record = true) => {
    setState((st) => {
      if (!st) return st
      if (record) {
        history.current.push(st.draft)
        if (history.current.length > 100) history.current.shift()
        future.current = []
      }
      return { ...st, draft: fn(st.draft) }
    })
  }, [])

  const checkpoint = useCallback(() => {
    setState((st) => {
      if (st) {
        history.current.push(st.draft)
        future.current = []
      }
      return st
    })
  }, [])

  const undo = useCallback(() => {
    const prev = history.current.pop()
    if (!prev) return
    setState((st) => {
      if (!st) return st
      future.current.push(st.draft)
      return { ...st, draft: prev }
    })
  }, [])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    setState((st) => {
      if (!st) return st
      history.current.push(st.draft)
      return { ...st, draft: next }
    })
  }, [])

  const reset = useCallback(() => {
    history.current = []
    future.current = []
    setState(null)
  }, [])

  // bookings change table statuses while the editor is open: always show the live status
  const draft = useMemo(() => {
    if (!state) return null
    const live = new Map((serverTables ?? []).map((t) => [t.id, t]))
    return {
      ...state.draft,
      tables: state.draft.tables.map((t) => {
        const s = live.get(t.id)
        return s && s.status !== t.status
          ? { ...t, status: s.status, held_until: s.held_until }
          : t
      }),
    }
  }, [state, serverTables])

  const diff = useMemo(() => {
    if (!state) return null
    const { base: b, draft: d } = state
    const baseT = new Map(b.tables.map((t) => [t.id, t]))
    const baseS = new Map(b.shapes.map((s) => [s.id, s]))
    const ids = new Set(d.tables.map((t) => t.id))
    const sids = new Set(d.shapes.map((s) => s.id))
    const newTables = d.tables.filter((t) => isTemp(t.id))
    const changedTables = d.tables.filter((t) => {
      const o = baseT.get(t.id)
      return o && !sameLayout(o, t)
    })
    const deletedTables = b.tables.filter((t) => !ids.has(t.id))
    const shapesChanged =
      d.shapes.length !== b.shapes.length ||
      d.shapes.some((s) => {
        const o = baseS.get(s.id)
        return !o || !sameShape(o, s)
      }) ||
      b.shapes.some((s) => !sids.has(s.id))
    const count =
      newTables.length +
      changedTables.length +
      deletedTables.length +
      (shapesChanged ? 1 : 0)
    return { newTables, changedTables, deletedTables, shapesChanged, count }
  }, [state])

  return { draft, update, checkpoint, undo, redo, reset, diff }
}
