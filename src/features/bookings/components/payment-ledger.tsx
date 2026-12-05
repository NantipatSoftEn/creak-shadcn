import { useState } from 'react'
import { format } from 'date-fns'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Ban,
  CheckCheck,
  ImagePlus,
  Loader2,
  RotateCcw,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { checkSlip } from '@/features/booking/api'
import { dueText, voidedIds } from '@/features/booking/payment'
import {
  adminAddSlip,
  qk,
  useAddPayment,
  useConfirmBooking,
  useResumeBooking,
  useVoidPayment,
} from '@/features/events/data/api'
import { baht, paymentKindLabel } from '@/features/events/data/constants'
import type {
  BookingPayment,
  BookingWithDetails,
} from '@/features/events/data/types'
import { moneyOf } from '../payment-flags'

const dt = (s: string) => format(new Date(s), 'd MMM yyyy HH:mm')

/** Red / amber flags under a status: overdue, refund owed, stranded money, slip waiting. */
export function MoneyBadges({
  overdue,
  refund,
  stranded,
  pendingSlip,
}: {
  overdue: boolean
  refund: number
  stranded: boolean
  pendingSlip?: boolean
}) {
  if (!overdue && refund <= 0 && !stranded && !pendingSlip) return null
  return (
    <div className='mt-1 flex flex-wrap gap-1'>
      {overdue && (
        <span className='rounded bg-destructive px-1.5 py-0.5 text-[11px] font-semibold text-white'>
          เกินกำหนด
        </span>
      )}
      {stranded && (
        <span className='rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold text-white'>
          มีเงินค้าง ต้องคืน/ติดตาม
        </span>
      )}
      {refund > 0 && (
        <span className='rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-400'>
          จ่ายเกิน ต้องคืน {baht(refund)}
        </span>
      )}
      {pendingSlip && (
        <span className='rounded bg-violet-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-400'>
          สลิปรอตรวจ
        </span>
      )}
    </div>
  )
}

/** Money box of the booking sheet: totals, flags, payment history, add entry, decide by hand. */
export function PaymentLedger({ booking: b }: { booking: BookingWithDetails }) {
  const m = moneyOf(b)
  const due = dueText(b.event?.installment_due_at)
  const voided = voidedIds(b.booking_payments)
  const active = [
    'pending_payment',
    'awaiting_review',
    'partially_paid',
    'rejected',
  ].includes(b.status)
  const [confirming, setConfirming] = useState(false)
  const confirm = useConfirmBooking()
  const resume = useResumeBooking()
  const overpaidReview = b.status === 'awaiting_review' && m.refund > 0

  return (
    <div className='grid gap-3'>
      <h3 className='flex items-center gap-2 font-semibold'>
        <Wallet className='size-4' /> การชำระเงิน
      </h3>
      <div className='grid gap-1 rounded-md border p-3 text-sm'>
        <Row label='ยอดที่ต้องชำระ' value={baht(b.total_amount)} />
        <Row
          label='ชำระแล้ว'
          value={baht(m.paid)}
          className='text-emerald-700 dark:text-emerald-400'
        />
        <Row label='คงเหลือ' value={baht(m.remaining)} strong />
        {m.minPercent != null && (
          <Row
            label={`ขั้นต่ำ ${m.minPercent}%`}
            value={baht(m.minAmount)}
            className='text-muted-foreground'
          />
        )}
        {due && (
          <Row
            label='ชำระครบภายใน'
            value={due}
            className={cn(
              'text-muted-foreground',
              m.overdue && 'font-semibold text-destructive'
            )}
          />
        )}
        <MoneyBadges
          overdue={m.overdue}
          refund={m.refund}
          stranded={m.stranded}
        />
        {(m.stranded || overpaidReview) && (
          <p className='mt-1 flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300'>
            <AlertTriangle className='mt-0.5 size-3.5 shrink-0' />
            {m.stranded
              ? 'ลูกค้าโอนมาแล้วแต่ยังไม่ถึงขั้นต่ำ และหมดเวลาล็อก/สลิปไม่ผ่านซ้ำ: เลือกยืนยันการจอง ให้เวลาลูกค้าชำระต่อ หรือคืนเงินแล้วยกเลิก'
              : 'ลูกค้าโอนเกินยอด: บันทึกการคืนเงินส่วนเกิน หรือยืนยันการจองแล้วคืนเงินภายหลัง'}
          </p>
        )}
      </div>

      {active && (
        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='outline'
            size='sm'
            onClick={() => setConfirming(true)}
          >
            <CheckCheck /> ยืนยันการจองเลย
          </Button>
          {(b.status === 'awaiting_review' ||
            b.status === 'rejected' ||
            m.stranded) && (
            <Button
              variant='outline'
              size='sm'
              disabled={resume.isPending}
              onClick={() =>
                resume.mutate(
                  { bookingId: b.id },
                  {
                    onSuccess: () =>
                      toast.success('ปรับสถานะตามยอดที่ชำระแล้ว'),
                    onError: (e) => toast.error(e.message),
                  }
                )
              }
            >
              <RotateCcw /> คืนสถานะตามยอดที่ชำระ
            </Button>
          )}
        </div>
      )}

      <LedgerList entries={b.booking_payments} voided={voided} />
      <AddEntry booking={b} />

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`ยืนยัน ${b.booking_no} เลย?`}
        desc={
          m.remaining > 0
            ? `ยังค้างชำระ ${baht(m.remaining)} การจองจะเป็น "ยืนยันแล้ว" และโต๊ะถูกจองทันที ลูกค้าจะได้อีเมลยืนยัน`
            : 'การจองจะเป็น "ยืนยันแล้ว" โต๊ะถูกจอง และลูกค้าจะได้อีเมลยืนยัน'
        }
        confirmText='ยืนยันการจอง'
        cancelBtnText='ไม่ใช่'
        isLoading={confirm.isPending}
        handleConfirm={() =>
          confirm.mutate(
            { bookingId: b.id },
            {
              onSuccess: () => {
                toast.success('ยืนยันการจองแล้ว')
                setConfirming(false)
              },
              onError: (e) => toast.error(e.message),
            }
          )
        }
      />
    </div>
  )
}

function Row({
  label,
  value,
  strong,
  className,
}: {
  label: string
  value: string
  strong?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex justify-between gap-3',
        strong && 'font-semibold',
        className
      )}
    >
      <span>{label}</span>
      <span className='tabular-nums'>{value}</span>
    </div>
  )
}

const kindTone: Record<BookingPayment['kind'], string> = {
  slip: 'text-emerald-700 dark:text-emerald-400',
  cash: 'text-emerald-700 dark:text-emerald-400',
  refund: 'text-destructive',
  void: 'text-muted-foreground',
}

function LedgerList({
  entries,
  voided,
}: {
  entries: BookingPayment[]
  voided: Set<string>
}) {
  const [voiding, setVoiding] = useState<BookingPayment | null>(null)
  const [note, setNote] = useState('')
  const voidIt = useVoidPayment()
  if (entries.length === 0)
    return (
      <p className='text-sm text-muted-foreground'>ยังไม่มีรายการชำระเงิน</p>
    )
  const byId = new Map(entries.map((e) => [e.id, e]))
  return (
    <>
      <ul className='divide-y rounded-md border text-sm'>
        {entries.map((e) => {
          const isVoided = voided.has(e.id)
          const target = e.voids_id ? byId.get(e.voids_id) : null
          return (
            <li key={e.id} className='grid gap-0.5 px-3 py-2'>
              <div className='flex items-center justify-between gap-2'>
                <span className={cn('font-medium', isVoided && 'line-through')}>
                  {paymentKindLabel[e.kind]}
                  {e.source === 'slip2go' && (
                    <span className='ms-1 text-xs font-normal text-muted-foreground'>
                      (Slip2Go)
                    </span>
                  )}
                  {e.source === 'backfill' && (
                    <span className='ms-1 text-xs font-normal text-muted-foreground'>
                      (ข้อมูลเดิม)
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    'tabular-nums',
                    kindTone[e.kind],
                    isVoided && 'line-through opacity-60'
                  )}
                >
                  {e.kind === 'refund' ? '-' : e.kind === 'void' ? '±' : '+'}
                  {baht(e.amount)}
                </span>
              </div>
              <div className='flex items-center justify-between gap-2 text-xs text-muted-foreground'>
                <span>
                  {dt(e.created_at)} ·{' '}
                  {e.created_by_email ??
                    (e.source === 'slip2go' ? 'อัตโนมัติ' : 'ระบบ')}
                </span>
                {e.kind !== 'void' && !isVoided && (
                  <button
                    type='button'
                    className='text-destructive underline'
                    onClick={() => {
                      setNote('')
                      setVoiding(e)
                    }}
                  >
                    ยกเลิกรายการ
                  </button>
                )}
              </div>
              {target && (
                <div className='text-xs text-muted-foreground'>
                  ยกเลิก: {paymentKindLabel[target.kind]} {baht(target.amount)}{' '}
                  ({dt(target.created_at)})
                </div>
              )}
              {e.note && <div className='text-xs'>{e.note}</div>}
              {isVoided && (
                <div className='text-xs text-muted-foreground'>
                  (ถูกยกเลิกแล้ว ไม่นับยอด)
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={!!voiding}
        onOpenChange={(o) => !o && setVoiding(null)}
        title='ยกเลิกรายการนี้?'
        desc={`ระบบจะเพิ่มรายการ "ยกเลิกรายการ" และไม่นับ${
          voiding
            ? ` ${paymentKindLabel[voiding.kind]} ${baht(voiding.amount)}`
            : ''
        } อีก (ประวัติเดิมยังอยู่)`}
        confirmText='ยกเลิกรายการ'
        cancelBtnText='กลับ'
        destructive
        disabled={!note.trim()}
        isLoading={voidIt.isPending}
        handleConfirm={() =>
          voiding &&
          voidIt.mutate(
            { paymentId: voiding.id, note: note.trim() },
            {
              onSuccess: () => {
                toast.success('ยกเลิกรายการแล้ว')
                setVoiding(null)
              },
              onError: (e) => toast.error(e.message),
            }
          )
        }
      >
        <div className='grid gap-2'>
          <Label htmlFor='void-note'>เหตุผล</Label>
          <Textarea
            id='void-note'
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder='เช่น กรอกยอดผิด'
          />
        </div>
      </ConfirmDialog>
    </>
  )
}

type EntryKind = 'slip' | 'cash' | 'refund'

/** Admin adds money: a slip (checked by Slip2Go), cash / other, or a refund. */
function AddEntry({ booking: b }: { booking: BookingWithDetails }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<EntryKind>('slip')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const add = useAddPayment()
  const qc = useQueryClient()

  const reset = () => {
    setAmount('')
    setNote('')
    setFile(null)
  }

  const n = Number(amount)
  const valid =
    Number.isFinite(n) &&
    n > 0 &&
    (kind === 'slip' ? !!file : note.trim().length > 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    if (kind !== 'slip') {
      add.mutate(
        { bookingId: b.id, kind, amount: n, note: note.trim(), image: file },
        {
          onSuccess: () => {
            toast.success(
              kind === 'cash' ? 'บันทึกรับเงินแล้ว' : 'บันทึกคืนเงินแล้ว'
            )
            reset()
            setOpen(false)
          },
          onError: (err) => toast.error(err.message),
        }
      )
      return
    }
    setBusy(true)
    try {
      const slipId = await adminAddSlip({
        bookingId: b.id,
        bookingNo: b.booking_no,
        file: file!,
        amount: n,
      })
      const r = await checkSlip({ slipId })
      if (r.counted || r.confirmed)
        toast.success(
          `Slip2Go ผ่าน นับยอดแล้ว ${r.payment ? baht(r.payment.counted ?? n) : ''}`
        )
      else
        toast.error(
          `Slip2Go ไม่ผ่าน: ${r.message} ดูที่การ์ดสลิปด้านล่าง แล้วเลือก "ยืนยันนับยอด" หรือ "ยกเลิกสลิป"`
        )
      reset()
      setOpen(false)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
      qc.invalidateQueries({ queryKey: qk.bookings })
    }
  }

  if (!open)
    return (
      <Button variant='outline' size='sm' onClick={() => setOpen(true)}>
        <ImagePlus /> เพิ่มรายการชำระ / คืนเงิน
      </Button>
    )

  return (
    <form onSubmit={submit} className='grid gap-3 rounded-md border p-3'>
      <Tabs value={kind} onValueChange={(v) => setKind(v as EntryKind)}>
        <TabsList className='w-full'>
          <TabsTrigger value='slip'>สลิป</TabsTrigger>
          <TabsTrigger value='cash'>เงินสด / อื่นๆ</TabsTrigger>
          <TabsTrigger value='refund'>คืนเงิน</TabsTrigger>
        </TabsList>
      </Tabs>
      <p className='text-xs text-muted-foreground'>
        {kind === 'slip'
          ? 'ตรวจด้วย Slip2Go: ผ่านแล้วนับยอดทันที ไม่ผ่านจะขึ้นเตือนสีแดงให้เลือกเองว่าจะนับหรือยกเลิก'
          : kind === 'cash'
            ? 'ไม่ตรวจสลิป นับยอดทันที ระบุที่มาของเงินในหมายเหตุ'
            : `หักออกจากยอดที่ชำระแล้ว (ชำระแล้ว ${baht(Number(b.paid_amount))})`}
      </p>
      <div className='grid gap-1.5'>
        <Label htmlFor='pe-amt'>ยอดเงิน (บาท)</Label>
        <Input
          id='pe-amt'
          type='number'
          inputMode='decimal'
          min={0}
          step='0.01'
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      {(kind === 'slip' || kind === 'refund') && (
        <div className='grid gap-1.5'>
          <Label htmlFor='pe-file'>
            {kind === 'slip' ? 'รูปสลิป' : 'สลิปคืนเงิน (ไม่บังคับ)'}
          </Label>
          <Input
            id='pe-file'
            type='file'
            accept='image/jpeg,image/png,image/webp'
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
      )}
      {kind !== 'slip' && (
        <div className='grid gap-1.5'>
          <Label htmlFor='pe-note'>หมายเหตุ</Label>
          <Textarea
            id='pe-note'
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              kind === 'cash'
                ? 'เช่น รับเงินสดหน้างาน'
                : 'เช่น คืนส่วนเกินโอนเข้าบัญชีลูกค้า'
            }
          />
        </div>
      )}
      <div className='grid grid-cols-2 gap-2'>
        <Button
          type='button'
          variant='ghost'
          onClick={() => {
            reset()
            setOpen(false)
          }}
        >
          <Ban /> ยกเลิก
        </Button>
        <Button type='submit' disabled={!valid || busy || add.isPending}>
          {(busy || add.isPending) && <Loader2 className='animate-spin' />}
          บันทึก
        </Button>
      </div>
    </form>
  )
}
