import { useState } from 'react'
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Copy,
  ExternalLink,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { SlipCheck } from '../api'
import { dueText, payLink, summarize } from '../payment'
import { SlipForm } from './slip-form'

const baht = (n: number) => n.toLocaleString('th-TH')

/** The customer's pay page link with a copy button. */
export function PayLinkBox({ token }: { token: string }) {
  const url = payLink(window.location.origin, token)
  return (
    <div className='grid gap-2 rounded-xl border bg-muted/40 p-3 text-start text-sm'>
      <div className='font-medium'>ลิงก์ชำระเพิ่ม / ดูสถานะการชำระ</div>
      <div className='font-mono text-xs break-all text-muted-foreground'>
        {url}
      </div>
      <div className='flex gap-2'>
        <Button
          type='button'
          size='sm'
          variant='outline'
          className='rounded-full'
          onClick={() =>
            navigator.clipboard
              .writeText(url)
              .then(() => toast.success('คัดลอกลิงก์แล้ว'))
              .catch(() => toast.error('คัดลอกไม่ได้'))
          }
        >
          <Copy /> คัดลอกลิงก์
        </Button>
        <Button asChild size='sm' variant='ghost' className='rounded-full'>
          <a href={url} target='_blank' rel='noreferrer'>
            <ExternalLink /> เปิด
          </a>
        </Button>
      </div>
      <p className='text-xs text-muted-foreground'>
        เก็บลิงก์นี้ไว้ ใช้โอนส่วนที่เหลือและดูประวัติการชำระ
        (อย่าส่งต่อให้คนอื่น)
      </p>
    </div>
  )
}

/**
 * What happened to the customer's slip and where their money stands: confirmed, partially paid,
 * still short of the minimum (send more right here), rejected (send again) or waiting for admins.
 */
export function PaymentResult({
  token,
  bookingNo,
  total,
  initial,
  title,
  description = (t) => <p className='text-sm text-muted-foreground'>{t}</p>,
  onClose,
}: {
  token: string
  bookingNo: string
  total: number
  initial: SlipCheck | undefined
  /** renders the heading (a DialogTitle inside a dialog) */
  title: (text: string) => React.ReactNode
  /** renders the explanation (a DialogDescription inside a dialog) */
  description?: (text: string) => React.ReactNode
  onClose: () => void
}) {
  const [check, setCheck] = useState(initial)
  const [more, setMore] = useState(false)
  const p = check?.payment ?? null
  const s = summarize(p?.total ?? total, p?.paid ?? 0, p?.min_percent ?? null)
  const cancelled = check?.cancelled === true
  const rejected = check?.rejected === true && !cancelled
  const status = p?.status
  const confirmed = status === 'confirmed' || check?.confirmed === true
  const partial = status === 'partially_paid'
  const belowMin = !rejected && status === 'pending_payment' && s.paid > 0
  const overpaid = status === 'awaiting_review' && s.overpaid > 0
  const hold = dueText(p?.expires_at ?? check?.retry_until)
  const due = dueText(p?.due_at)
  const failed = cancelled || rejected

  const [heading, desc] = confirmed
    ? ['ยืนยันการจองแล้ว', 'ชำระครบแล้ว โต๊ะเป็นของคุณ']
    : cancelled
      ? [
          'การจองถูกยกเลิก',
          `${check!.message} ส่งสลิปไม่ผ่านครบ 3 ครั้ง ระบบจึงยกเลิกการจองและปล่อยโต๊ะแล้ว ถ้ายังต้องการโต๊ะ กรุณาจองใหม่`,
        ]
      : rejected
        ? [
            'สลิปไม่ผ่านการตรวจ',
            `ส่งสลิปใหม่ได้เลย โต๊ะยังล็อกไว้ให้${hold ? `ถึง ${hold}` : 'ชั่วคราว'} ถ้าเลยเวลานี้โต๊ะจะหลุด`,
          ]
        : partial
          ? [
              'ชำระขั้นต่ำแล้ว โต๊ะล็อกไว้ให้คุณ',
              `ชำระส่วนที่เหลือ ${baht(s.remaining)} บาท${due ? ` ภายใน ${due}` : ''} แล้วระบบจะยืนยันการจองให้`,
            ]
          : belowMin
            ? [
                `ได้รับแล้ว ${baht(s.paid)} บาท`,
                `ยังขาดอีก ${baht(s.shortOfMin)} บาท ถึงขั้นต่ำ ${baht(s.minAmount)} บาท` +
                  (hold
                    ? ` กรุณาโอนเพิ่มภายใน ${hold} มิฉะนั้นโต๊ะจะหลุด`
                    : ''),
              ]
            : overpaid
              ? [
                  'ได้รับเงินแล้ว รอผู้จัดตรวจ',
                  `ยอดที่โอนเกินยอดที่ต้องชำระ ${baht(s.overpaid)} บาท ผู้จัดจะตรวจและติดต่อคืนส่วนเกิน`,
                ]
              : check?.result === 'failed'
                ? [
                    'ส่งการจองเรียบร้อย',
                    `สลิปยังไม่ผ่าน: ${check.message} ผู้จัดจะตรวจอีกครั้ง ระหว่างนี้โต๊ะยังล็อกไว้ให้คุณ`,
                  ]
                : [
                    'ส่งการจองเรียบร้อย',
                    'ผู้จัดจะตรวจสลิปและยืนยันการจองให้ ระหว่างนี้โต๊ะถูกล็อกไว้ให้คุณแล้ว',
                  ]

  const Icon = failed
    ? CircleAlert
    : belowMin
      ? Clock
      : partial
        ? Wallet
        : CircleCheck
  const tone = failed
    ? 'text-destructive'
    : belowMin
      ? 'text-amber-500'
      : partial
        ? 'text-sky-500'
        : 'text-emerald-500'

  const showForm = rejected || belowMin || (partial && more)

  return (
    <div className='grid justify-items-center gap-3 text-center'>
      <Icon className={`size-16 ${tone}`} />
      {title(heading)}
      {description(desc)}
      <div className='rounded-xl border bg-muted/40 px-6 py-3'>
        <div className='text-xs text-muted-foreground'>เลขจองของคุณ</div>
        <div className='font-mono text-2xl font-bold'>{bookingNo}</div>
        <div className='text-sm text-muted-foreground'>
          ยอด {baht(s.total)} บาท
          {s.paid > 0 && !confirmed && (
            <>
              {' '}
              · ชำระแล้ว {baht(s.paid)} · คงเหลือ {baht(s.remaining)}
            </>
          )}
        </div>
      </div>
      {!cancelled && <PayLinkBox token={token} />}
      {showForm && (
        <div className='w-full text-start'>
          <SlipForm
            key={`${check?.retry_until ?? ''}-${s.paid}`}
            token={token}
            bookingNo={bookingNo}
            summary={s}
            dueAt={p?.due_at ?? null}
            initialFailure={
              rejected
                ? check?.attempts_left != null && check.retry_until
                  ? `${check.message} (ส่งได้อีก ${check.attempts_left} ครั้ง)`
                  : check?.message
                : undefined
            }
            onDone={(c) => {
              setCheck(c)
              setMore(false)
            }}
          />
        </div>
      )}
      {partial && !more && (
        <Button
          variant='outline'
          className='rounded-full'
          onClick={() => setMore(true)}
        >
          <Wallet /> ชำระส่วนที่เหลือตอนนี้
        </Button>
      )}
      <Button
        variant={showForm ? 'ghost' : 'default'}
        className='mt-2 rounded-full px-8'
        onClick={onClose}
      >
        {showForm ? 'ปิด แล้วชำระทีหลังผ่านลิงก์' : 'เสร็จสิ้น'}
      </Button>
    </div>
  )
}
