import { format } from 'date-fns'
import { useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { th } from 'date-fns/locale'
import { AlertTriangle, Copy, Receipt } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  type PayPage as PayPageData,
  payPageKey,
  usePayPage,
} from '@/features/booking/api'
import { BookingHeader } from '@/features/booking/components/booking-header'
import { PayLinkBox } from '@/features/booking/components/payment-result'
import { SlipForm } from '@/features/booking/components/slip-form'
import { dueText, isOverdue, summarize } from '@/features/booking/payment'
import { StatusBadge } from '@/features/events/components/status-badge'
import { bookingStatusLabel } from '@/features/events/data/constants'
import { LookupForm } from './lookup-form'

const route = getRouteApi('/pay/$token')
const baht = (n: number) => Number(n).toLocaleString('th-TH')
const when = (iso: string) =>
  format(new Date(iso), 'd MMM yyyy HH:mm', { locale: th })

/** Customer "ชำระเพิ่ม" page, opened with the booking's secret link. */
export function PayPage() {
  const { token } = route.useParams()
  const { data, isLoading, error } = usePayPage(token)
  return (
    <Shell>
      {isLoading ? (
        <Skeleton className='h-96 rounded-xl' />
      ) : error || !data ? (
        <div className='grid gap-4 rounded-2xl border p-6'>
          <div>
            <h1 className='text-xl font-bold'>ไม่พบการจอง</h1>
            <p className='text-sm text-muted-foreground'>
              {error?.message ??
                'ลิงก์ไม่ถูกต้อง ค้นหาด้วยเลขจองและเบอร์โทรที่ใช้จองแทนได้'}
            </p>
          </div>
          <LookupForm />
        </div>
      ) : (
        <PayView token={token} page={data} />
      )}
    </Shell>
  )
}

/** /pay: find the booking with booking no. + phone. */
export function PayLookup() {
  return (
    <Shell>
      <div className='grid gap-4 rounded-2xl border p-6'>
        <div>
          <h1 className='text-xl font-bold'>ชำระเพิ่ม / ดูสถานะการจอง</h1>
          <p className='text-sm text-muted-foreground'>
            ใช้เลขจองและเบอร์โทรที่กรอกตอนจอง
          </p>
        </div>
        <LookupForm />
      </div>
    </Shell>
  )
}

function PayView({ token, page: b }: { token: string; page: PayPageData }) {
  const qc = useQueryClient()
  const ev = b.event
  const s = summarize(b.total_amount, b.paid_amount, ev.installment_min_percent)
  const due = dueText(ev.installment_due_at)
  const overdue = isOverdue(ev.installment_due_at, b.status, s.paid, s.total)
  const canPay =
    s.remaining > 0 &&
    [
      'pending_payment',
      'awaiting_review',
      'partially_paid',
      'rejected',
    ].includes(b.status)
  const pendingSlip = b.slips.some((x) => x.status === 'pending')

  const history = [
    ...b.payments.map((p) => ({
      id: p.id,
      at: p.created_at,
      label:
        p.kind === 'refund'
          ? 'คืนเงิน'
          : p.kind === 'cash'
            ? 'รับชำระ (เงินสด / อื่นๆ)'
            : 'รับชำระ (สลิป)',
      amount: p.kind === 'refund' ? -p.amount : p.amount,
      note: null as string | null,
      tone: p.kind === 'refund' ? 'text-destructive' : 'text-emerald-600',
    })),
    ...b.slips.map((x) => ({
      id: x.id,
      at: x.created_at,
      label: x.status === 'pending' ? 'สลิปรอตรวจ' : 'สลิปไม่ผ่าน',
      amount: x.amount ?? null,
      note: x.reject_reason,
      tone: 'text-muted-foreground',
    })),
  ].sort((a, c) => c.at.localeCompare(a.at))

  return (
    <div className='grid gap-5'>
      <section className='grid gap-1'>
        <p className='text-sm text-muted-foreground'>{ev.name}</p>
        <h1 className='flex flex-wrap items-center gap-2 text-2xl font-extrabold'>
          <span className='font-mono'>{b.booking_no}</span>
          <StatusBadge status={b.status} label={bookingStatusLabel[b.status]} />
          {overdue && (
            <StatusBadge
              status='rejected'
              label='เกินกำหนดชำระ'
              className='bg-destructive text-white'
            />
          )}
        </h1>
        <p className='text-sm'>
          {b.shop_name ? `${b.shop_name} · ` : ''}
          {b.customer_name} · โต๊ะ {b.tables.map((t) => t.code).join(', ')}
        </p>
      </section>

      <section className='grid gap-2 rounded-2xl border p-5'>
        <Line label='ยอดรวมที่ต้องชำระ' value={`${baht(s.total)} บาท`} />
        <Line
          label='ชำระแล้ว'
          value={`${baht(s.paid)} บาท`}
          className='text-emerald-700 dark:text-emerald-400'
        />
        <Line label='คงเหลือ' value={`${baht(s.remaining)} บาท`} big />
        {s.minPercent != null && (
          <Line
            label={`ขั้นต่ำ ${s.minPercent}% เพื่อล็อกโต๊ะ`}
            value={
              s.shortOfMin > 0
                ? `${baht(s.minAmount)} บาท (ยังขาด ${baht(s.shortOfMin)})`
                : `${baht(s.minAmount)} บาท ✓`
            }
          />
        )}
        {due && s.remaining > 0 && (
          <Line
            label='ชำระครบภายใน'
            value={due}
            className={cn(overdue && 'font-semibold text-destructive')}
          />
        )}
        {b.status === 'pending_payment' && b.expires_at && (
          <Line
            label='โต๊ะล็อกไว้ถึง'
            value={dueText(b.expires_at) ?? '-'}
            className='text-amber-700 dark:text-amber-400'
          />
        )}
        {s.overpaid > 0 && (
          <p className='flex items-center gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300'>
            <AlertTriangle className='size-4 shrink-0' />
            ชำระเกิน {baht(s.overpaid)} บาท ผู้จัดจะติดต่อคืนส่วนเกิน
          </p>
        )}
        {pendingSlip && (
          <p className='text-sm text-violet-700 dark:text-violet-400'>
            มีสลิปรอผู้จัดตรวจ ยอดจะอัปเดตเมื่อตรวจเสร็จ
          </p>
        )}
        {b.status === 'confirmed' && (
          <p className='text-sm font-medium text-emerald-700 dark:text-emerald-400'>
            ชำระครบแล้ว การจองได้รับการยืนยัน
          </p>
        )}
      </section>

      {canPay && (
        <section className='grid gap-4 rounded-2xl border p-5'>
          <h2 className='font-semibold'>โอนเงินเพิ่ม</h2>
          <Bank ev={ev} />
          <SlipForm
            key={`${s.paid}-${b.slips.length}`}
            token={token}
            bookingNo={b.booking_no}
            summary={s}
            dueAt={ev.installment_due_at}
            onDone={() => qc.invalidateQueries({ queryKey: payPageKey(token) })}
          />
        </section>
      )}

      <section className='grid gap-2'>
        <h2 className='flex items-center gap-2 font-semibold'>
          <Receipt className='size-4' /> ประวัติการชำระ
        </h2>
        {history.length === 0 ? (
          <p className='text-sm text-muted-foreground'>ยังไม่มีรายการ</p>
        ) : (
          <ul className='divide-y rounded-xl border'>
            {history.map((h) => (
              <li key={h.id} className='flex items-start gap-3 px-4 py-3'>
                <div className='min-w-0 flex-1'>
                  <div className='text-sm font-medium'>{h.label}</div>
                  <div className='text-xs text-muted-foreground'>
                    {when(h.at)}
                  </div>
                  {h.note && (
                    <div className='text-xs text-destructive'>{h.note}</div>
                  )}
                </div>
                {h.amount != null && (
                  <div className={cn('tabular-nums', h.tone)}>
                    {h.amount < 0 ? '-' : ''}
                    {baht(Math.abs(h.amount))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PayLinkBox token={token} />
    </div>
  )
}

function Line({
  label,
  value,
  big,
  className,
}: {
  label: string
  value: string
  big?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-3 text-sm',
        big && 'text-base font-bold',
        className
      )}
    >
      <span className={cn(!big && 'text-muted-foreground')}>{label}</span>
      <span className={cn('text-end tabular-nums', big && 'text-2xl')}>
        {value}
      </span>
    </div>
  )
}

function Bank({ ev }: { ev: PayPageData['event'] }) {
  const copy = (text: string) =>
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success('คัดลอกเลขบัญชีแล้ว'))
      .catch(() => toast.error('คัดลอกไม่ได้'))
  if (!ev.bank_account_no && !ev.bank_name)
    return (
      <p className='text-sm whitespace-pre-line'>
        {ev.bank_info || 'ผู้จัดยังไม่ได้ใส่เลขบัญชี'}
      </p>
    )
  return (
    <div className='grid gap-1 rounded-xl bg-muted/40 p-4'>
      <div className='text-xs text-muted-foreground'>โอนเงินมาที่บัญชี</div>
      <div className='flex flex-wrap items-center gap-2 font-semibold'>
        {ev.bank_name}
        {ev.bank_account_no && (
          <>
            <span className='font-mono text-lg tracking-wide'>
              {ev.bank_account_no}
            </span>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-7 rounded-full px-3 text-xs'
              onClick={() => copy(ev.bank_account_no!.replace(/\D/g, ''))}
            >
              <Copy className='size-3' /> คัดลอก
            </Button>
          </>
        )}
      </div>
      {ev.bank_account_name && (
        <div className='text-sm text-muted-foreground'>
          ชื่อบัญชี: {ev.bank_account_name}
        </div>
      )}
      {ev.bank_info && (
        <div className='text-sm whitespace-pre-line text-muted-foreground'>
          {ev.bank_info}
        </div>
      )}
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className='min-h-svh bg-background'>
      <BookingHeader />
      <main className='mx-auto grid max-w-xl gap-6 px-4 py-6'>{children}</main>
    </div>
  )
}
