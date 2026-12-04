import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ArrowLeftRight, Check, ExternalLink, ImageOff, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { StatusBadge } from '@/features/events/components/status-badge'
import {
  slipUrl,
  useApproveSlip,
  useCancelBooking,
  useRejectSlip,
} from '@/features/events/data/api'
import {
  baht,
  bookingStatusLabel,
  slipStatusLabel,
} from '@/features/events/data/constants'
import type {
  BookingWithDetails,
  PaymentSlip,
} from '@/features/events/data/types'
import { canChangeTables } from '../can-change'

const dt = (s: string | null) =>
  s ? format(new Date(s), 'd MMM yyyy HH:mm') : '-'

export function BookingSheet({
  booking: b,
  onOpenChange,
  onChangeTables,
}: {
  booking: BookingWithDetails | null
  onOpenChange: (o: boolean) => void
  onChangeTables: (bookingId: string) => void
}) {
  const [cancelOpen, setCancelOpen] = useState(false)
  const cancel = useCancelBooking()
  const canCancel =
    b &&
    ['pending_payment', 'awaiting_review', 'rejected', 'confirmed'].includes(
      b.status
    )

  return (
    <Sheet open={!!b} onOpenChange={onOpenChange}>
      <SheetContent className='w-full gap-0 overflow-y-auto sm:max-w-lg'>
        {b && (
          <>
            <SheetHeader>
              <SheetTitle className='flex items-center gap-2'>
                {b.booking_no}
                <StatusBadge
                  status={b.status}
                  label={bookingStatusLabel[b.status]}
                />
              </SheetTitle>
              <SheetDescription>
                {b.event?.name} · จองเมื่อ {dt(b.created_at)}
              </SheetDescription>
            </SheetHeader>
            <div className='grid gap-5 px-4 pb-6'>
              <dl className='grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-sm'>
                {b.shop_name && (
                  <>
                    <dt className='text-muted-foreground'>ร้าน / แบรนด์</dt>
                    <dd className='font-medium'>{b.shop_name}</dd>
                  </>
                )}
                <dt className='text-muted-foreground'>ชื่อ</dt>
                <dd>{b.customer_name}</dd>
                <dt className='text-muted-foreground'>เบอร์</dt>
                <dd>
                  <a href={`tel:${b.phone}`} className='underline'>
                    {b.phone}
                  </a>
                </dd>
                {b.product_category && (
                  <>
                    <dt className='text-muted-foreground'>ประเภทสินค้า</dt>
                    <dd>{b.product_category}</dd>
                  </>
                )}
                <dt className='text-muted-foreground'>ไฟฟ้าในบูท</dt>
                <dd>{b.needs_power ? 'ต้องการ' : 'ไม่ต้องการ'}</dd>
                {b.line_id && (
                  <>
                    <dt className='text-muted-foreground'>LINE</dt>
                    <dd>{b.line_id}</dd>
                  </>
                )}
                {b.email && (
                  <>
                    <dt className='text-muted-foreground'>อีเมล</dt>
                    <dd>{b.email}</dd>
                  </>
                )}
                {b.expires_at && b.status === 'pending_payment' && (
                  <>
                    <dt className='text-muted-foreground'>ล็อกถึง</dt>
                    <dd>{dt(b.expires_at)}</dd>
                  </>
                )}
                {b.customer_note && (
                  <>
                    <dt className='text-muted-foreground'>ข้อความลูกค้า</dt>
                    <dd>{b.customer_note}</dd>
                  </>
                )}
                {b.admin_note && (
                  <>
                    <dt className='text-muted-foreground'>โน้ตแอดมิน</dt>
                    <dd>{b.admin_note}</dd>
                  </>
                )}
              </dl>

              <div className='rounded-md border'>
                {b.booking_tables.map((x) => (
                  <div
                    key={x.table?.id}
                    className='flex justify-between border-b px-3 py-2 text-sm last:border-0'
                  >
                    <span className='font-semibold'>{x.table?.code}</span>
                    <span className='tabular-nums'>{baht(x.price)}</span>
                  </div>
                ))}
                {b.power_fee > 0 && (
                  <div className='flex justify-between border-b px-3 py-2 text-sm'>
                    <span>ค่าไฟฟ้า</span>
                    <span className='tabular-nums'>{baht(b.power_fee)}</span>
                  </div>
                )}
                <div className='flex justify-between bg-muted/50 px-3 py-2 text-sm font-semibold'>
                  <span>ยอดที่ต้องชำระ</span>
                  <span className='tabular-nums'>{baht(b.total_amount)}</span>
                </div>
              </div>

              {b.logo_path && <LogoPreview path={b.logo_path} />}

              <div className='grid gap-3'>
                <h3 className='font-semibold'>
                  สลิป ({b.payment_slips.length})
                </h3>
                {b.payment_slips.length === 0 && (
                  <p className='text-sm text-muted-foreground'>
                    ลูกค้ายังไม่ได้ส่งสลิป
                  </p>
                )}
                {b.payment_slips.map((s, i) => (
                  <SlipCard
                    key={s.id}
                    slip={s}
                    expected={b.total_amount}
                    latest={i === 0}
                    bookingOpen={[
                      'awaiting_review',
                      'rejected',
                      'pending_payment',
                    ].includes(b.status)}
                  />
                ))}
              </div>

              {canChangeTables(b.status) && (
                <Button variant='outline' onClick={() => onChangeTables(b.id)}>
                  <ArrowLeftRight /> เปลี่ยนโต๊ะ
                </Button>
              )}
              {canCancel && (
                <Button
                  variant='outline'
                  className='text-destructive'
                  onClick={() => setCancelOpen(true)}
                >
                  ยกเลิกการจองและปลดโต๊ะ
                </Button>
              )}
            </div>
            <ConfirmDialog
              open={cancelOpen}
              onOpenChange={setCancelOpen}
              title={`ยกเลิก ${b.booking_no}?`}
              desc='โต๊ะทั้งหมดในการจองนี้จะกลับมาว่างให้คนอื่นจองได้ทันที'
              confirmText='ยกเลิกการจอง'
              cancelBtnText='ไม่ใช่'
              destructive
              isLoading={cancel.isPending}
              handleConfirm={() =>
                cancel.mutate(
                  { bookingId: b.id },
                  {
                    onSuccess: () => {
                      toast.success('ยกเลิกการจองแล้ว')
                      setCancelOpen(false)
                    },
                  }
                )
              }
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function SlipCard({
  slip,
  expected,
  latest,
  bookingOpen,
}: {
  slip: PaymentSlip
  expected: number
  latest: boolean
  bookingOpen: boolean
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [release, setRelease] = useState(false)
  const approve = useApproveSlip()
  const reject = useRejectSlip()

  useEffect(() => {
    let alive = true
    slipUrl(slip.image_path)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [slip.image_path])

  const mismatch = slip.amount != null && slip.amount !== expected
  const reviewable = latest && slip.status === 'pending' && bookingOpen

  return (
    <div className='grid gap-3 rounded-md border p-3'>
      <div className='flex items-center justify-between text-sm'>
        <span>ส่งเมื่อ {dt(slip.created_at)}</span>
        <StatusBadge
          status={slip.status}
          label={slipStatusLabel[slip.status]}
        />
      </div>
      {url && !failed ? (
        <a
          href={url}
          target='_blank'
          rel='noreferrer'
          className='group relative'
        >
          <img
            src={url}
            alt='สลิปโอนเงิน'
            className='max-h-[420px] w-full rounded bg-muted object-contain'
            onError={() => setFailed(true)}
          />
          <ExternalLink className='absolute end-2 top-2 size-4 opacity-0 group-hover:opacity-100' />
        </a>
      ) : (
        <div className='flex h-32 items-center justify-center gap-2 rounded bg-muted text-sm text-muted-foreground'>
          <ImageOff className='size-4' />
          {failed ? 'เปิดรูปสลิปไม่ได้' : 'กำลังโหลดรูป…'}
        </div>
      )}
      <dl className='grid grid-cols-2 gap-1 text-sm'>
        <dt className='text-muted-foreground'>ยอดในสลิป</dt>
        <dd className={mismatch ? 'font-semibold text-destructive' : ''}>
          {baht(slip.amount)}
          {mismatch && ` (ต้องชำระ ${baht(expected)})`}
        </dd>
        <dt className='text-muted-foreground'>เวลาโอน</dt>
        <dd>{dt(slip.transferred_at)}</dd>
        {slip.reject_reason && (
          <>
            <dt className='text-muted-foreground'>เหตุผลที่ไม่ผ่าน</dt>
            <dd>{slip.reject_reason}</dd>
          </>
        )}
      </dl>
      {reviewable && !rejecting && (
        <div className='grid grid-cols-2 gap-2'>
          <Button
            variant='outline'
            onClick={() => setRejecting(true)}
            disabled={approve.isPending}
          >
            <X /> ไม่ผ่าน
          </Button>
          <Button
            onClick={() =>
              approve.mutate(
                { slipId: slip.id },
                {
                  onSuccess: () =>
                    toast.success('อนุมัติแล้ว โต๊ะถูกจองเรียบร้อย'),
                }
              )
            }
            disabled={approve.isPending}
          >
            <Check /> อนุมัติ
          </Button>
        </div>
      )}
      {reviewable && rejecting && (
        <div className='grid gap-2'>
          <Label htmlFor={`r-${slip.id}`}>เหตุผล (ลูกค้าจะเห็น)</Label>
          <Textarea
            id={`r-${slip.id}`}
            rows={2}
            value={reason}
            placeholder='เช่น ยอดไม่ตรง / สลิปไม่ชัด'
            onChange={(e) => setReason(e.target.value)}
          />
          <label className='flex items-center gap-2 text-sm'>
            <Checkbox
              checked={release}
              onCheckedChange={(v) => setRelease(v === true)}
            />
            ยกเลิกการจองและปลดโต๊ะเลย (ถ้าไม่เลือก ลูกค้าส่งสลิปใหม่ได้)
          </label>
          <div className='grid grid-cols-2 gap-2'>
            <Button variant='ghost' onClick={() => setRejecting(false)}>
              กลับ
            </Button>
            <Button
              variant='destructive'
              disabled={!reason.trim() || reject.isPending}
              onClick={() =>
                reject.mutate(
                  { slipId: slip.id, reason: reason.trim(), release },
                  {
                    onSuccess: () => {
                      toast.success('บันทึกว่าไม่ผ่านแล้ว')
                      setRejecting(false)
                    },
                  }
                )
              }
            >
              ยืนยันไม่ผ่าน
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function LogoPreview({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    slipUrl(path, 'logos')
      .then((u) => alive && setUrl(u))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [path])
  return (
    <div className='grid gap-2'>
      <h3 className='font-semibold'>โลโก้ร้าน</h3>
      {url ? (
        <a
          href={url}
          target='_blank'
          rel='noreferrer'
          className='flex items-center gap-3 rounded-md border p-2 text-sm hover:bg-muted/50'
        >
          <img
            src={url}
            alt='โลโก้ร้าน'
            className='size-32 rounded bg-white object-contain'
          />
          เปิดไฟล์ขนาดเต็มเพื่อดาวน์โหลด
          <ExternalLink className='ms-auto size-4' />
        </a>
      ) : (
        <p className='text-sm text-muted-foreground'>กำลังโหลด…</p>
      )}
    </div>
  )
}
