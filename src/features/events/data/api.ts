import { useEffect } from 'react'
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { supabase, unwrap } from '@/lib/supabase'
import type {
  BookingStatus,
  BookingWithDetails,
  BoothTable,
  LayoutShape,
  McEvent,
  Zone,
} from './types'

export const qk = {
  events: ['events'] as const,
  event: (id: string) => ['events', id] as const,
  zones: (eventId: string) => ['zones', eventId] as const,
  tables: (eventId: string) => ['tables', eventId] as const,
  shapes: (eventId: string) => ['shapes', eventId] as const,
  bookings: ['bookings'] as const,
  stats: ['stats'] as const,
}

// ------------------------------------------------------------------ events

export type EventInput = Partial<Omit<McEvent, 'id' | 'created_at'>> & {
  id?: string
  name: string
  slug: string
}

export function useEvents() {
  return useQuery({
    queryKey: qk.events,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('events')
          .select('*')
          .order('created_at', { ascending: false })
      ) as McEvent[],
  })
}

export function useEvent(id: string) {
  return useQuery({
    queryKey: qk.event(id),
    queryFn: async () =>
      unwrap(
        await supabase.from('events').select('*').eq('id', id).single()
      ) as McEvent,
  })
}

export function useSaveEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: EventInput) => {
      const q = id
        ? supabase.from('events').update(input).eq('id', id)
        : supabase.from('events').insert(input)
      return unwrap(await q.select().single()) as McEvent
    },
    onSuccess: (ev) => {
      qc.invalidateQueries({ queryKey: qk.events })
      qc.setQueryData(qk.event(ev.id), ev)
    },
  })
}

export function useDeleteEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await supabase.from('events').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  })
}

export function useCopyLayout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { from: string; to: string }) =>
      unwrap(
        await supabase.rpc('copy_layout', {
          p_from_event: args.from,
          p_to_event: args.to,
        })
      ) as number,
    onSuccess: (_n, { to }) => invalidateLayout(qc, to),
  })
}

export async function uploadFloorplan(eventId: string, file: File) {
  const ext = file.name.split('.').pop() ?? 'png'
  const path = `${eventId}/${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('floorplans')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw new Error(error.message)
  return supabase.storage.from('floorplans').getPublicUrl(path).data.publicUrl
}

// ------------------------------------------------------------------ zones

export function useZones(eventId: string) {
  return useQuery({
    queryKey: qk.zones(eventId),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('zones')
          .select('*')
          .eq('event_id', eventId)
          .order('sort_order')
          .order('name')
      ) as Zone[],
  })
}

export function useSaveZone(eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<Zone> & { name: string }) => {
      const q = id
        ? supabase.from('zones').update(input).eq('id', id)
        : supabase.from('zones').insert({ ...input, event_id: eventId })
      return unwrap(await q.select().single()) as Zone
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.zones(eventId) }),
  })
}

export function useDeleteZone(eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await supabase.from('zones').delete().eq('id', id)),
    onSuccess: () => invalidateLayout(qc, eventId),
  })
}

// ------------------------------------------------------------------ tables

export function useTables(eventId: string) {
  return useQuery({
    queryKey: qk.tables(eventId),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('tables')
          .select('*')
          .eq('event_id', eventId)
          .order('code')
      ) as BoothTable[],
  })
}

export type TableInput = Partial<BoothTable> & { code: string }

/** Insert new rows (no id) and update existing rows (with id) in one go. */
export function useSaveTables(eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (rows: TableInput[]) => {
      const withId = rows.filter((r) => r.id)
      const fresh = rows
        .filter((r) => !r.id)
        .map(({ id: _id, ...r }) => ({ ...r, event_id: eventId }))
      if (withId.length)
        unwrap(
          await supabase
            .from('tables')
            .upsert(withId.map((r) => ({ ...r, event_id: eventId })))
        )
      if (fresh.length) unwrap(await supabase.from('tables').insert(fresh))
      return rows.length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tables(eventId) }),
  })
}

export function useDeleteTables(eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) =>
      unwrap(await supabase.from('tables').delete().in('id', ids)),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tables(eventId) }),
  })
}

// ------------------------------------------------------------------ shapes

export function useShapes(eventId: string) {
  return useQuery({
    queryKey: qk.shapes(eventId),
    queryFn: async () =>
      unwrap(
        await supabase
          .from('layout_shapes')
          .select('*')
          .eq('event_id', eventId)
          .order('created_at')
      ) as LayoutShape[],
  })
}

/** Replace the shapes of an event with the given list. */
export async function saveShapes(eventId: string, shapes: LayoutShape[]) {
  const keep = shapes.filter((s) => !s.id.startsWith('new-')).map((s) => s.id)
  let del = supabase.from('layout_shapes').delete().eq('event_id', eventId)
  if (keep.length) del = del.not('id', 'in', `(${keep.join(',')})`)
  unwrap(await del)
  const rows = shapes.map(({ id, ...s }) => ({
    ...s,
    ...(id.startsWith('new-') ? {} : { id }),
    event_id: eventId,
  }))
  const existing = rows.filter((r) => 'id' in r)
  const fresh = rows.filter((r) => !('id' in r))
  if (existing.length)
    unwrap(await supabase.from('layout_shapes').upsert(existing))
  if (fresh.length) unwrap(await supabase.from('layout_shapes').insert(fresh))
}

function invalidateLayout(qc: QueryClient, eventId: string) {
  qc.invalidateQueries({ queryKey: qk.zones(eventId) })
  qc.invalidateQueries({ queryKey: qk.tables(eventId) })
  qc.invalidateQueries({ queryKey: qk.shapes(eventId) })
  qc.invalidateQueries({ queryKey: qk.event(eventId) })
}

/** Keep the table statuses of an event live while a page is open. */
export function useTablesRealtime(eventId: string) {
  const qc = useQueryClient()
  useEffect(() => {
    const ch = supabase
      .channel(`tables-${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tables',
          filter: `event_id=eq.${eventId}`,
        },
        () => qc.invalidateQueries({ queryKey: qk.tables(eventId) })
      )
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [eventId, qc])
}

// ------------------------------------------------------------------ bookings

const bookingSelect =
  '*, event:events(id,name,installment_min_percent,installment_due_at), booking_tables(price, table:tables(id,code,zone:zones(name,color))), payment_slips(*), booking_payments(*)'

export function useBookings(filter: {
  eventId?: string
  status?: BookingStatus | 'all'
}) {
  return useQuery({
    queryKey: [...qk.bookings, filter],
    queryFn: async () => {
      let q = supabase
        .from('bookings')
        .select(bookingSelect)
        .order('created_at', { ascending: false })
        .limit(500)
      if (filter.eventId) q = q.eq('event_id', filter.eventId)
      if (filter.status && filter.status !== 'all')
        q = q.eq('status', filter.status)
      const rows = unwrap(await q) as BookingWithDetails[]
      for (const b of rows) {
        b.payment_slips.sort((a, c) => c.created_at.localeCompare(a.created_at))
        b.booking_payments.sort((a, c) =>
          a.created_at.localeCompare(c.created_at)
        )
      }
      return rows
    },
  })
}

export function useBookingsRealtime() {
  const qc = useQueryClient()
  useEffect(() => {
    const refresh = () => {
      qc.invalidateQueries({ queryKey: qk.bookings })
      qc.invalidateQueries({ queryKey: qk.stats })
    }
    const ch = supabase
      .channel('bookings-admin')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        refresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'payment_slips' },
        refresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'booking_payments' },
        refresh
      )
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [qc])
}

export async function slipUrl(
  path: string,
  bucket: 'slips' | 'logos' = 'slips'
) {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 10)
  if (error) throw new Error(error.message)
  return data.signedUrl
}

function useBookingMutation<A>(fn: (args: A) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.bookings })
      qc.invalidateQueries({ queryKey: qk.stats })
      qc.invalidateQueries({ queryKey: ['tables'] })
    },
  })
}

export const useApproveSlip = () =>
  useBookingMutation(async (a: { slipId: string; note?: string }) =>
    unwrap(
      await supabase.rpc('approve_slip', {
        p_slip_id: a.slipId,
        p_admin_note: a.note ?? null,
      })
    )
  )

export const useRejectSlip = () =>
  useBookingMutation(
    async (a: { slipId: string; reason: string; release: boolean }) =>
      unwrap(
        await supabase.rpc('reject_slip', {
          p_slip_id: a.slipId,
          p_reason: a.reason,
          p_release: a.release,
        })
      )
  )

export const useCancelBooking = () =>
  useBookingMutation(async (a: { bookingId: string; reason?: string }) =>
    unwrap(
      await supabase.rpc('cancel_booking', {
        p_booking_id: a.bookingId,
        p_reason: a.reason ?? null,
      })
    )
  )

export const useChangeBookingTables = () =>
  useBookingMutation(
    async (a: { bookingId: string; tableIds: string[]; note?: string }) =>
      (
        unwrap(
          await supabase.rpc('change_booking_tables', {
            p_booking_id: a.bookingId,
            p_table_ids: a.tableIds,
            p_note: a.note ?? null,
          })
        ) as { old_total: number; new_total: number }[]
      )[0]
  )

// ------------------------------------------------------------------ payments (ledger)

/** Cash / other received, or a refund given back. Both need a note; a refund may carry a slip. */
export const useAddPayment = () =>
  useBookingMutation(
    async (a: {
      bookingId: string
      kind: 'cash' | 'refund'
      amount: number
      note: string
      image?: File | null
    }) => {
      let path: string | null = null
      if (a.image) {
        path = `refunds/${a.bookingId}/${crypto.randomUUID()}.${a.image.name.split('.').pop()?.toLowerCase() || 'jpg'}`
        const up = await supabase.storage
          .from('slips')
          .upload(path, a.image, { contentType: a.image.type })
        if (up.error) throw new Error(up.error.message)
      }
      return unwrap(
        await supabase.rpc('admin_add_payment', {
          p_booking_id: a.bookingId,
          p_kind: a.kind,
          p_amount: a.amount,
          p_note: a.note,
          p_image_path: path,
        })
      )
    }
  )

/** Admin uploads a slip; the caller then asks verify-slip to check it (see admin-payments). */
export async function adminAddSlip(a: {
  bookingId: string
  bookingNo: string
  file: File
  amount: number
}) {
  const path = `${a.bookingNo}/admin-${crypto.randomUUID()}.${a.file.name.split('.').pop()?.toLowerCase() || 'jpg'}`
  const up = await supabase.storage
    .from('slips')
    .upload(path, a.file, { contentType: a.file.type })
  if (up.error) throw new Error(up.error.message)
  return unwrap(
    await supabase.rpc('admin_add_slip', {
      p_booking_id: a.bookingId,
      p_image_path: path,
      p_amount: a.amount,
    })
  ) as string
}

export const useCountSlip = () =>
  useBookingMutation(
    async (a: { slipId: string; amount: number; note?: string }) =>
      unwrap(
        await supabase.rpc('admin_count_slip', {
          p_slip_id: a.slipId,
          p_amount: a.amount,
          p_note: a.note ?? null,
        })
      )
  )

export const useDiscardSlip = () =>
  useBookingMutation(async (a: { slipId: string; reason?: string }) =>
    unwrap(
      await supabase.rpc('admin_discard_slip', {
        p_slip_id: a.slipId,
        p_reason: a.reason ?? null,
      })
    )
  )

export const useVoidPayment = () =>
  useBookingMutation(async (a: { paymentId: string; note: string }) =>
    unwrap(
      await supabase.rpc('admin_void_payment', {
        p_payment_id: a.paymentId,
        p_note: a.note,
      })
    )
  )

export const useConfirmBooking = () =>
  useBookingMutation(async (a: { bookingId: string; note?: string }) =>
    unwrap(
      await supabase.rpc('admin_confirm_booking', {
        p_booking_id: a.bookingId,
        p_note: a.note ?? null,
      })
    )
  )

export const useResumeBooking = () =>
  useBookingMutation(async (a: { bookingId: string; note?: string }) =>
    unwrap(
      await supabase.rpc('admin_resume_booking', {
        p_booking_id: a.bookingId,
        p_note: a.note ?? null,
      })
    )
  )

export const useReleaseExpired = () =>
  useBookingMutation(
    async () => unwrap(await supabase.rpc('release_expired_holds')) as number
  )

// ------------------------------------------------------------------ dashboard

export type EventStats = {
  event: McEvent
  total: number
  available: number
  held: number
  booked: number
  blocked: number
  revenue: number
  awaitingReview: number
}

export function useDashboardStats() {
  return useQuery({
    queryKey: qk.stats,
    queryFn: async () => {
      const [events, tables, bookings] = await Promise.all([
        supabase
          .from('events')
          .select('*')
          .in('status', ['draft', 'open', 'closed'])
          .order('created_at', { ascending: false }),
        supabase.from('tables').select('event_id,status'),
        supabase.from('bookings').select('event_id,status,total_amount'),
      ])
      const evs = unwrap(events) as McEvent[]
      const ts = unwrap(tables) as Pick<BoothTable, 'event_id' | 'status'>[]
      const bs = unwrap(bookings) as {
        event_id: string
        status: BookingStatus
        total_amount: number
      }[]
      return evs.map<EventStats>((event) => {
        const et = ts.filter((t) => t.event_id === event.id)
        const eb = bs.filter((b) => b.event_id === event.id)
        const count = (s: string) => et.filter((t) => t.status === s).length
        return {
          event,
          total: et.length,
          available: count('available'),
          held: count('held'),
          booked: count('booked'),
          blocked: count('blocked'),
          revenue: eb
            .filter((b) => b.status === 'confirmed')
            .reduce((s, b) => s + b.total_amount, 0),
          awaitingReview: eb.filter((b) => b.status === 'awaiting_review')
            .length,
        }
      })
    },
  })
}

// ------------------------------------------------------------------ layout editor

const pickLayout = (t: BoothTable) => ({
  zone_id: t.zone_id,
  code: t.code,
  price_override: t.price_override,
  x: Math.round(t.x),
  y: Math.round(t.y),
  w: Math.round(t.w),
  h: Math.round(t.h),
  rotation: t.rotation,
  note: t.note,
})

/**
 * Save the editor's diff. Existing rows only get their layout columns written,
 * so a booking that changed a table's status meanwhile is never overwritten.
 */
export async function saveLayout(
  eventId: string,
  d: {
    newTables: BoothTable[]
    changedTables: BoothTable[]
    deletedTables: BoothTable[]
    shapes: LayoutShape[] | null
  }
) {
  if (d.deletedTables.length)
    unwrap(
      await supabase
        .from('tables')
        .delete()
        .in(
          'id',
          d.deletedTables.map((t) => t.id)
        )
    )
  // updates one by one keeps unrelated columns untouched; batches stay small in practice
  await Promise.all(
    d.changedTables.map(async (t) =>
      unwrap(await supabase.from('tables').update(pickLayout(t)).eq('id', t.id))
    )
  )
  if (d.newTables.length)
    unwrap(
      await supabase.from('tables').insert(
        d.newTables.map((t) => ({
          ...pickLayout(t),
          event_id: eventId,
          status: t.status === 'blocked' ? 'blocked' : 'available',
        }))
      )
    )
  if (d.shapes) await saveShapes(eventId, d.shapes)
}

/** Open or close tables for sale right away (only those not tied to a booking). */
export async function setTablesSaleStatus(
  ids: string[],
  status: 'available' | 'blocked'
) {
  return unwrap(
    await supabase
      .from('tables')
      .update({ status })
      .in('id', ids)
      .in('status', ['available', 'blocked'])
      .select('id')
  ) as { id: string }[]
}

/** Signed URLs for many shop logos at once (admin only), by storage path. */
export function useLogoUrls(paths: string[]) {
  const key = [...new Set(paths)].sort()
  return useQuery({
    queryKey: ['logo-urls', key],
    enabled: key.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from('logos')
        .createSignedUrls(key, 60 * 60)
      if (error) throw new Error(error.message)
      return new Map(
        data
          .filter((d) => d.path && d.signedUrl)
          .map((d) => [d.path!, d.signedUrl])
      )
    },
  })
}
