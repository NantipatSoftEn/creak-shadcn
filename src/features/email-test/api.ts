import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, unwrap } from '@/lib/supabase'

const FN = 'send-booking-email'

export type DnsRecord = {
  record: string
  name: string
  type: string
  value: string
  status: string
  ttl?: string
  priority?: number
}

export type ResendDomain = {
  id: string
  name: string
  status: string
  region?: string
  created_at?: string
  records?: DnsRecord[]
}

export type EmailLog = {
  id: string
  booking_id: string | null
  to_email: string | null
  intended_email: string | null
  subject: string | null
  kind: 'confirmation' | 'test' | 'resend'
  status: 'sent' | 'failed'
  resend_id: string | null
  error: string | null
  created_at: string
  booking: { booking_no: string } | null
}

export type EmailStatus = {
  domain_name: string
  domain: ResendDomain | null
  domain_error: string | null
  has_api_key: boolean
  from: string
  redirect_to: string | null
  logs: EmailLog[]
  today_sent: number
  daily_limit: number
}

export type SendResult = {
  ok: boolean
  id: string | null
  error: string | null
  to: string | null
  subject: string
}

/** Turn a function error into a readable message (see slip2go-monitor/api.ts). */
async function explain(error: Error & { context?: unknown }) {
  const ctx = error.context
  if (ctx instanceof Response) {
    const text = await ctx.text().catch(() => '')
    try {
      const j = JSON.parse(text) as { error?: string; message?: string }
      return `${j.error ?? j.message ?? text} (HTTP ${ctx.status})`
    } catch {
      return `${text || error.message} (HTTP ${ctx.status})`
    }
  }
  if (ctx instanceof Error)
    return `${error.message}: ${ctx.message} (ตรวจว่า deploy function ${FN} แล้ว)`
  return error.message
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(FN, { body })
  if (error) throw new Error(await explain(error))
  return data as T
}

export const emailStatusKey = ['email-status'] as const

export function useEmailStatus() {
  return useQuery({
    queryKey: emailStatusKey,
    queryFn: () => call<EmailStatus>({ action: 'status' }),
    retry: false,
    refetchInterval: 60 * 1000,
  })
}

export function useEmailPreview(bookingId: string | null) {
  return useQuery({
    queryKey: ['email-preview', bookingId],
    enabled: !!bookingId,
    retry: false,
    queryFn: () =>
      call<{ subject: string; html: string; text: string }>({
        action: 'preview',
        booking_id: bookingId,
      }),
  })
}

export function useTestEmail() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: { bookingId: string; to: string }) =>
      call<SendResult>({ action: 'test', booking_id: a.bookingId, to: a.to }),
    onSettled: () => qc.invalidateQueries({ queryKey: emailStatusKey }),
  })
}

/** "ส่งอีเมลอีกครั้ง" from the booking sheet. */
export function useResendConfirmation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (bookingId: string) =>
      call<SendResult>({
        action: 'send',
        booking_id: bookingId,
        kind: 'resend',
      }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['bookings'] })
      qc.invalidateQueries({ queryKey: emailStatusKey })
    },
  })
}

export type BookingOption = {
  id: string
  booking_no: string
  customer_name: string
  shop_name: string | null
  email: string | null
  status: string
  event: { name: string } | null
}

/** Recent bookings to preview the email with. */
export function useBookingOptions() {
  return useQuery({
    queryKey: ['email-booking-options'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('bookings')
          .select(
            'id, booking_no, customer_name, shop_name, email, status, event:events(name)'
          )
          .order('created_at', { ascending: false })
          .limit(100)
      ) as unknown as BookingOption[],
  })
}
