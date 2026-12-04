import { useMutation, useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from '@/lib/supabase'

/** One call to Slip2Go as the slip2go-admin function reports it. */
export type Slip2GoCall<T = unknown> = {
  endpoint: string
  httpStatus: number
  ms: number
  auth: string
  body: { code?: string; message?: string; data?: T } & Record<string, unknown>
}

export type AccountInfo = {
  shopName?: string
  package?: string
  packageExpiredDate?: string
  tokenLimit?: number
  tokenRemaining?: number
  creditRemaining?: number
  autoRenewalPackage?: boolean
  checkSlipByCredit?: boolean
  quotaQrLimit?: number
  quotaQrRemaining?: number
  tokenPerSlip?: number
  estimatedQuotaSlip?: number
}

export type SlipData = {
  referenceId?: string
  transRef?: string
  dateTime?: string
  amount?: number
  receiver?: {
    account?: {
      name?: string | null
      bank?: { account?: string | null } | null
      proxy?: { type?: string | null; account?: string | null } | null
    }
    bank?: { id?: string; name?: string | null }
  }
  sender?: {
    account?: { name?: string | null; bank?: { account?: string | null } }
    bank?: { id?: string; name?: string | null }
  }
}

export type VerifyCall = Slip2GoCall<SlipData> & {
  verdict: { status: 'passed' | 'failed' | 'error'; message: string } | null
}

/**
 * Turn a function error into a readable message. `error.context` is the HTTP
 * Response only when the function answered with an error status; when the request
 * never reached it (not deployed, CORS, offline) it is the underlying fetch error.
 */
async function explain(error: Error & { context?: unknown }) {
  const ctx = error.context
  if (ctx instanceof Response) {
    const text = await ctx.text().catch(() => '')
    try {
      const j = JSON.parse(text) as { error?: string; message?: string; msg?: string }
      return `${j.error ?? j.message ?? j.msg ?? text} (HTTP ${ctx.status})`
    } catch {
      return `${text || error.message} (HTTP ${ctx.status})`
    }
  }
  if (ctx instanceof Error)
    return `${error.message}: ${ctx.message} (ตรวจว่า deploy function slip2go-admin แล้ว)`
  return error.message
}

async function call<T>(body: FormData | { action: string }): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('slip2go-admin', {
    body,
  })
  if (error) throw new Error(await explain(error))
  return data as T
}

export function useSlip2GoAccount() {
  return useQuery({
    queryKey: ['slip2go-account'],
    queryFn: () => call<Slip2GoCall<AccountInfo>>({ action: 'account' }),
    retry: false,
    refetchInterval: 5 * 60 * 1000,
  })
}

/** Whether verify-slip accepts made-up results (SLIP2GO_ALLOW_MOCK), so the page can warn. */
export function useSlip2GoMock() {
  return useQuery({
    queryKey: ['slip2go-mock'],
    queryFn: () => call<{ allowed: boolean }>({ action: 'mock' }),
    retry: false,
    refetchInterval: 60 * 1000,
  })
}

export function useTestSlip() {
  return useMutation({
    mutationFn: (a: {
      file: File
      amount: string
      accountNo: string
      accountName: string
    }) => {
      const form = new FormData()
      form.append('action', 'verify')
      form.append('file', a.file)
      if (a.amount) form.append('amount', a.amount)
      if (a.accountNo) form.append('account_no', a.accountNo)
      if (a.accountName) form.append('account_name', a.accountName)
      return call<VerifyCall>(form)
    },
  })
}

export type RecentCheck = {
  id: string
  verify_status: 'checking' | 'passed' | 'failed' | 'error'
  verify_code: string | null
  verify_message: string | null
  verified_amount: number | null
  verified_at: string | null
  status: 'pending' | 'approved' | 'rejected'
  reviewed_by: string | null
  booking: { id: string; booking_no: string; total_amount: number } | null
}

/** The latest automatic checks the booking flow ran. */
export function useRecentChecks() {
  return useQuery({
    queryKey: ['slip2go-recent'],
    refetchInterval: 30 * 1000,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('payment_slips')
          .select(
            'id, verify_status, verify_code, verify_message, verified_amount, verified_at, status, reviewed_by, booking:bookings(id, booking_no, total_amount)'
          )
          .not('verify_status', 'is', null)
          .order('verified_at', { ascending: false, nullsFirst: true })
          .limit(30)
      ) as unknown as RecentCheck[],
  })
}
