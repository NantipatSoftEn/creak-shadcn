import { useMutation, useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from '@/lib/supabase'
import type {
  BoothTable,
  LayoutShape,
  McEvent,
  Zone,
} from '@/features/events/data/types'

/** Everything a customer needs to see the plan of one event. */
export function usePublicEvent(slug: string) {
  return useQuery({
    queryKey: ['public-event', slug],
    queryFn: async () => {
      const event = unwrap(
        await supabase.from('events').select('*').eq('slug', slug).maybeSingle()
      ) as McEvent | null
      if (!event) return null
      const [zones, shapes] = await Promise.all([
        supabase
          .from('zones')
          .select('*')
          .eq('event_id', event.id)
          .order('sort_order'),
        supabase.from('layout_shapes').select('*').eq('event_id', event.id),
      ])
      return {
        event,
        zones: unwrap(zones) as Zone[],
        shapes: unwrap(shapes) as LayoutShape[],
      }
    },
  })
}

export function useOpenEvents() {
  return useQuery({
    queryKey: ['public-events'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('events')
          .select('*')
          .in('status', ['open', 'closed'])
          .order('starts_at', { ascending: true, nullsFirst: false })
      ) as McEvent[],
  })
}

export type BookingForm = {
  shop_name: string
  customer_name: string
  phone: string
  email: string
  line_id: string
  product_category: string
  needs_power: boolean
  note: string
}

export type CreatedBooking = {
  booking_id: string
  booking_no: string
  total_amount: number
  expires_at: string | null
}

const extOf = (f: File) => f.name.split('.').pop()?.toLowerCase() || 'jpg'

async function upload(bucket: 'slips' | 'logos', folder: string, file: File) {
  const path = `${folder}/${crypto.randomUUID()}.${extOf(file)}`
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type })
  if (error) throw new Error(error.message)
  return path
}

/** Upload slip (and logo), then book the tables in one database call. */
export function useCreateBooking() {
  return useMutation({
    mutationFn: async (a: {
      eventId: string
      tableIds: string[]
      form: BookingForm
      slip: File
      slipAmount: number | null
      logo: File | null
    }) => {
      const [slipPath, logoPath] = await Promise.all([
        upload('slips', a.eventId, a.slip),
        a.logo ? upload('logos', a.eventId, a.logo) : Promise.resolve(null),
      ])
      const rows = unwrap(
        await supabase.rpc('create_booking', {
          p_event_id: a.eventId,
          p_table_ids: a.tableIds,
          p_customer_name: a.form.customer_name,
          p_phone: a.form.phone,
          p_email: a.form.email || null,
          p_line_id: a.form.line_id || null,
          p_shop_name: a.form.shop_name || null,
          p_note: a.form.note || null,
          p_product_category: a.form.product_category || null,
          p_needs_power: a.form.needs_power,
          p_logo_path: logoPath,
          p_slip_path: slipPath,
          p_slip_amount: a.slipAmount,
        })
      ) as CreatedBooking[]
      return rows[0]
    },
  })
}

export function useSubmitSlip() {
  return useMutation({
    mutationFn: async (a: {
      bookingNo: string
      phone: string
      file: File
      amount: number | null
      transferredAt: string | null
    }) => {
      const path = await upload(
        'slips',
        a.bookingNo.trim().toUpperCase(),
        a.file
      )
      return unwrap(
        await supabase.rpc('submit_slip', {
          p_booking_no: a.bookingNo.trim().toUpperCase(),
          p_phone: a.phone,
          p_image_path: path,
          p_amount: a.amount,
          p_transferred_at: a.transferredAt,
        })
      ) as string
    },
  })
}

/** Translate the database's English errors for customers. */
export function friendlyError(msg: string) {
  const map: [string, string][] = [
    ['no longer available', 'มีบางโต๊ะเพิ่งถูกจองไป กรุณาเลือกใหม่'],
    ['not open for booking', 'งานนี้ยังไม่เปิดให้จอง'],
    ['name and phone', 'กรุณากรอกชื่อและเบอร์โทร'],
    ['booking not found', 'ไม่พบเลขจองนี้ หรือเบอร์โทรไม่ตรง'],
    ['hold has expired', 'หมดเวลาชำระเงินแล้ว กรุณาจองใหม่'],
    ['cannot take a slip', 'การจองนี้ส่งสลิปไม่ได้แล้ว'],
  ]
  return map.find(([k]) => msg.includes(k))?.[1] ?? msg
}

export const priceOf = (t: BoothTable, zones: Zone[]) =>
  t.price_override ?? zones.find((z) => z.id === t.zone_id)?.price ?? 0

/**
 * Logos of confirmed bookings, by table id, as short-lived signed URLs.
 * `bookedKey` changes whenever a table turns booked, so the list refreshes with the plan.
 */
export function useBookedLogos(eventId: string, bookedKey: string) {
  return useQuery({
    queryKey: ['booked-logos', eventId, bookedKey],
    enabled: bookedKey.length > 0,
    staleTime: 30 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const logos = new Map<string, string>()
      const { data, error } = await supabase.rpc('booked_logos', {
        p_event_id: eventId,
      })
      // logos are a nice extra: never break the plan over them
      if (error || !data?.length) return logos
      const rows = data as { table_id: string; logo_path: string }[]
      const paths = [...new Set(rows.map((r) => r.logo_path))]
      const signed = await supabase.storage
        .from('logos')
        .createSignedUrls(paths, 60 * 60)
      const urlOf = new Map(
        (signed.data ?? [])
          .filter((s) => s.signedUrl && s.path)
          .map((s) => [s.path!, s.signedUrl])
      )
      for (const r of rows) {
        const url = urlOf.get(r.logo_path)
        if (url) logos.set(r.table_id, url)
      }
      return logos
    },
  })
}
