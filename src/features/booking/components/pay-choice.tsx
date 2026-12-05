import { CalendarClock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  dueText,
  type PayChoice,
  type PaymentSummary,
  plannedAmount,
} from '../payment'

const baht = (n: number) => n.toLocaleString('th-TH')

/**
 * "ชำระเต็มจำนวน / ชำระไม่เต็มจำนวน" for events with installments: the minimum, what is left and the
 * due date are always on screen. Events without installments show nothing (pay in full).
 */
export function PayChoiceBox({
  id,
  summary: s,
  dueAt,
  choice,
  onChoice,
  typed,
  onTyped,
  showError,
}: {
  id: string
  summary: PaymentSummary
  dueAt: string | null
  choice: PayChoice
  onChoice: (c: PayChoice) => void
  typed: string
  onTyped: (v: string) => void
  showError?: boolean
}) {
  if (s.minPercent == null) return null
  const plan = plannedAmount(choice, typed, s)
  const due = dueText(dueAt)
  return (
    <div className='grid gap-3 rounded-xl border p-4'>
      <RadioGroup
        value={choice}
        onValueChange={(v) => onChoice(v as PayChoice)}
        className='grid gap-2'
      >
        <label
          htmlFor={`${id}-full`}
          className={cn(
            'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5',
            choice === 'full' && 'border-primary bg-primary/5'
          )}
        >
          <RadioGroupItem id={`${id}-full`} value='full' />
          <span className='flex-1 font-medium'>ชำระเต็มจำนวน</span>
          <span className='tabular-nums'>{baht(s.remaining)} บาท</span>
        </label>
        <label
          htmlFor={`${id}-partial`}
          className={cn(
            'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5',
            choice === 'partial' && 'border-primary bg-primary/5'
          )}
        >
          <RadioGroupItem id={`${id}-partial`} value='partial' />
          <span className='flex-1 font-medium'>ชำระไม่เต็มจำนวน</span>
        </label>
      </RadioGroup>

      {choice === 'partial' && (
        <div className='grid gap-1.5'>
          <Label htmlFor={`${id}-amt`}>ยอดที่จะโอนครั้งนี้ (บาท)</Label>
          <Input
            id={`${id}-amt`}
            type='number'
            inputMode='decimal'
            min={1}
            max={s.remaining}
            value={typed}
            onChange={(e) => onTyped(e.target.value)}
            aria-invalid={!!(showError && plan.error)}
          />
          {showError && plan.error && (
            <p className='text-xs text-destructive'>{plan.error}</p>
          )}
          {!plan.error && plan.belowMin && (
            <p className='text-xs text-amber-700 dark:text-amber-400'>
              ต่ำกว่ายอดขั้นต่ำ: โต๊ะจะล็อกไว้ชั่วคราวเท่านั้น
              ต้องโอนเพิ่มให้ถึง {baht(s.minAmount)} บาท ก่อนหมดเวลาล็อก
            </p>
          )}
        </div>
      )}

      <dl className='grid gap-1 rounded-lg bg-muted/50 p-3 text-sm'>
        <div className='flex justify-between font-semibold'>
          <dt>ชำระขั้นต่ำ {s.minPercent}%</dt>
          <dd className='tabular-nums'>{baht(s.minAmount)} บาท</dd>
        </div>
        {s.paid > 0 && (
          <div className='flex justify-between text-muted-foreground'>
            <dt>ชำระแล้ว</dt>
            <dd className='tabular-nums'>{baht(s.paid)} บาท</dd>
          </div>
        )}
        <div className='flex justify-between text-muted-foreground'>
          <dt>
            {choice === 'partial' && !plan.error && plan.amount > 0
              ? 'คงเหลือหลังโอนครั้งนี้'
              : 'คงเหลือที่ต้องชำระ'}
          </dt>
          <dd className='tabular-nums'>
            {baht(
              choice === 'partial' && !plan.error && plan.amount > 0
                ? Math.max(0, s.remaining - plan.amount)
                : s.remaining
            )}{' '}
            บาท
          </dd>
        </div>
        {due && (
          <div className='flex items-center justify-between gap-2 pt-1 font-medium text-amber-700 dark:text-amber-400'>
            <dt className='flex items-center gap-1.5'>
              <CalendarClock className='size-4' /> ชำระครบภายใน
            </dt>
            <dd>{due}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
