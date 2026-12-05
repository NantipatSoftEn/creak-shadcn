import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useSaveEvent } from '../data/api'
import { eventStatusLabel, slugify } from '../data/constants'
import type { EventStatus, McEvent } from '../data/types'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: McEvent | null
  onSaved?: (ev: McEvent) => void
}

/** ISO time -> the browser's local "yyyy-MM-ddTHH:mm" for datetime-local inputs. */
const toLocal = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)

export function EventFormDialog({ open, onOpenChange, event, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[92svh] overflow-y-auto sm:max-w-lg'>
        {open && (
          <EventForm
            event={event}
            onDone={(ev) => {
              onOpenChange(false)
              onSaved?.(ev)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function EventForm({
  event,
  onDone,
}: {
  event?: McEvent | null
  onDone: (ev: McEvent) => void
}) {
  const save = useSaveEvent()
  const [f, setF] = useState({
    name: event?.name ?? '',
    slug: event?.slug ?? '',
    venue: event?.venue ?? '',
    starts_at: toLocal(event?.starts_at),
    ends_at: toLocal(event?.ends_at),
    status: (event?.status ?? 'draft') as EventStatus,
    hold_minutes: event?.hold_minutes ?? 15,
    bank_info: event?.bank_info ?? '',
    bank_name: event?.bank_name ?? '',
    bank_account_no: event?.bank_account_no ?? '',
    bank_account_name: event?.bank_account_name ?? '',
    power_fee: event?.power_fee ?? 500,
    contact_email: event?.contact_email ?? '',
    contact_line: event?.contact_line ?? '',
    installments: event?.installment_min_percent != null,
    installment_min_percent: event?.installment_min_percent ?? 50,
    installment_due_at: toLocal(event?.installment_due_at),
    categories: (
      event?.product_categories ?? [
        'การ์ด / ของสะสม',
        'การ์ดเกม (TCG)',
        'ฟิกเกอร์ / โมเดล',
        'อุปกรณ์เสริม (ซอง กล่อง แฟ้ม)',
        'อื่นๆ',
      ]
    ).join('\n'),
  })
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF((p) => ({ ...p, [k]: v }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return toast.error('ใส่ชื่องานก่อน')
    const contactEmail = f.contact_email.trim()
    if (contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail))
      return toast.error('อีเมลสำหรับตอบกลับไม่ถูกต้อง')
    const minPct = Math.round(Number(f.installment_min_percent))
    if (f.installments && !(minPct >= 1 && minPct <= 100))
      return toast.error('ขั้นต่ำต้องอยู่ระหว่าง 1–100%')
    save.mutate(
      {
        id: event?.id,
        name: f.name.trim(),
        slug: f.slug.trim() || slugify(f.name),
        venue: f.venue || null,
        starts_at: fromLocal(f.starts_at),
        ends_at: fromLocal(f.ends_at),
        status: f.status,
        hold_minutes: Number(f.hold_minutes) || 15,
        bank_info: f.bank_info || null,
        bank_name: f.bank_name || null,
        bank_account_no: f.bank_account_no || null,
        bank_account_name: f.bank_account_name || null,
        power_fee: Number(f.power_fee) || 0,
        contact_email: contactEmail || null,
        contact_line: f.contact_line.trim() || null,
        installment_min_percent: f.installments ? minPct : null,
        installment_due_at: f.installments
          ? fromLocal(f.installment_due_at)
          : null,
        product_categories: f.categories
          .split('\n')
          .map((c) => c.trim())
          .filter(Boolean),
      },
      {
        onSuccess: (ev) => {
          toast.success(event ? 'บันทึกงานแล้ว' : 'สร้างงานแล้ว')
          onDone(ev)
        },
      }
    )
  }

  return (
    <form onSubmit={submit} className='grid gap-4'>
      <DialogHeader>
        <DialogTitle>{event ? 'แก้ไขงาน' : 'สร้างงานใหม่'}</DialogTitle>
        <DialogDescription>
          งานแต่ละครั้งมีผังโต๊ะ โซน และการจองของตัวเอง
        </DialogDescription>
      </DialogHeader>
      <div className='grid gap-2'>
        <Label htmlFor='ev-name'>ชื่องาน</Label>
        <Input
          id='ev-name'
          value={f.name}
          placeholder='MAYUCARD7'
          onChange={(e) => {
            const name = e.target.value
            setF((p) => ({
              ...p,
              name,
              slug:
                !event && (p.slug === '' || p.slug === slugify(p.name))
                  ? slugify(name)
                  : p.slug,
            }))
          }}
        />
      </div>
      <div className='grid grid-cols-2 gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='ev-slug'>Slug (ใช้ในลิงก์)</Label>
          <Input
            id='ev-slug'
            value={f.slug}
            onChange={(e) => set('slug', e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label>สถานะ</Label>
          <Select
            value={f.status}
            onValueChange={(v) => set('status', v as EventStatus)}
          >
            <SelectTrigger className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(eventStatusLabel).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='ev-venue'>สถานที่</Label>
        <Input
          id='ev-venue'
          value={f.venue}
          onChange={(e) => set('venue', e.target.value)}
        />
      </div>
      <div className='grid grid-cols-2 gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='ev-start'>เริ่ม</Label>
          <Input
            id='ev-start'
            type='datetime-local'
            value={f.starts_at}
            onChange={(e) => set('starts_at', e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='ev-end'>จบ</Label>
          <Input
            id='ev-end'
            type='datetime-local'
            value={f.ends_at}
            onChange={(e) => set('ends_at', e.target.value)}
          />
        </div>
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='ev-hold'>เวลาล็อกโต๊ะรอชำระ (นาที)</Label>
        <Input
          id='ev-hold'
          type='number'
          min={1}
          value={f.hold_minutes}
          onChange={(e) => set('hold_minutes', Number(e.target.value))}
        />
      </div>
      <div className='grid gap-3 rounded-lg border p-3'>
        <p className='text-sm font-medium'>บัญชีรับโอน</p>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-2'>
            <Label htmlFor='ev-bank-name'>ธนาคาร</Label>
            <Input
              id='ev-bank-name'
              placeholder='ธนาคารไทยพาณิชย์ (SCB)'
              value={f.bank_name}
              onChange={(e) => set('bank_name', e.target.value)}
            />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='ev-bank-no'>เลขบัญชี</Label>
            <Input
              id='ev-bank-no'
              value={f.bank_account_no}
              onChange={(e) => set('bank_account_no', e.target.value)}
            />
          </div>
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='ev-bank-acc'>ชื่อบัญชี</Label>
          <Input
            id='ev-bank-acc'
            value={f.bank_account_name}
            onChange={(e) => set('bank_account_name', e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='ev-bank'>ข้อความเพิ่มเติม (ไม่บังคับ)</Label>
          <Textarea
            id='ev-bank'
            rows={2}
            value={f.bank_info}
            onChange={(e) => set('bank_info', e.target.value)}
          />
        </div>
      </div>
      <div className='grid gap-3 rounded-lg border p-3'>
        <div>
          <p className='text-sm font-medium'>
            ติดต่อผู้จัด (ในอีเมลยืนยันการจอง)
          </p>
          <p className='text-xs text-muted-foreground'>
            ไม่บังคับ · เว้นว่างไว้ อีเมลจะไม่แสดงส่วนติดต่อ
          </p>
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-2'>
            <Label htmlFor='ev-contact-email'>อีเมลสำหรับตอบกลับ</Label>
            <Input
              id='ev-contact-email'
              type='email'
              placeholder='contact@example.com'
              value={f.contact_email}
              onChange={(e) => set('contact_email', e.target.value)}
            />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='ev-contact-line'>Line OA / เบอร์ติดต่อ</Label>
            <Input
              id='ev-contact-line'
              placeholder='@mayucard หรือ 081-234-5678'
              value={f.contact_line}
              onChange={(e) => set('contact_line', e.target.value)}
            />
          </div>
        </div>
      </div>
      <div className='grid gap-3 rounded-lg border p-3'>
        <label className='flex items-start gap-3'>
          <Checkbox
            id='ev-inst'
            checked={f.installments}
            onCheckedChange={(v) => set('installments', v === true)}
            className='mt-0.5'
          />
          <span>
            <span className='block text-sm font-medium'>
              ให้ทยอยโอนได้ (ชำระไม่เต็มจำนวน)
            </span>
            <span className='block text-xs text-muted-foreground'>
              ลูกค้าโอนถึงขั้นต่ำแล้วโต๊ะล็อกไว้ให้ (สถานะ ชำระบางส่วน)
              ครบยอดแล้วยืนยันอัตโนมัติ · ไม่เลือก = ต้องโอนเต็มจำนวน
            </span>
          </span>
        </label>
        {f.installments && (
          <div className='grid grid-cols-[8rem_1fr] gap-3'>
            <div className='grid content-start gap-2'>
              <Label htmlFor='ev-inst-min'>ขั้นต่ำ (%)</Label>
              <Input
                id='ev-inst-min'
                type='number'
                min={1}
                max={100}
                value={f.installment_min_percent}
                onChange={(e) =>
                  set('installment_min_percent', Number(e.target.value))
                }
              />
            </div>
            <div className='grid content-start gap-2'>
              <Label htmlFor='ev-inst-due'>ชำระครบภายใน</Label>
              <Input
                id='ev-inst-due'
                type='datetime-local'
                value={f.installment_due_at}
                onChange={(e) => set('installment_due_at', e.target.value)}
              />
              <p className='text-xs text-muted-foreground'>
                เลยกำหนดแล้วระบบไม่ยกเลิกเอง แค่ขึ้นป้าย &quot;เกินกำหนด&quot;
                ในหลังบ้าน
              </p>
            </div>
          </div>
        )}
      </div>
      <div className='grid grid-cols-[8rem_1fr] gap-3'>
        <div className='grid content-start gap-2'>
          <Label htmlFor='ev-power'>ค่าไฟต่อร้าน (บาท)</Label>
          <Input
            id='ev-power'
            type='number'
            min={0}
            value={f.power_fee}
            onChange={(e) => set('power_fee', Number(e.target.value))}
          />
          <p className='text-xs text-muted-foreground'>
            คิดครั้งเดียวต่อการจอง ไม่ว่าจองกี่โต๊ะ · 0 = ไม่มีตัวเลือกไฟ
          </p>
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='ev-cats'>ประเภทสินค้า (บรรทัดละ 1 ประเภท)</Label>
          <Textarea
            id='ev-cats'
            rows={4}
            value={f.categories}
            onChange={(e) => set('categories', e.target.value)}
          />
        </div>
      </div>
      <DialogFooter>
        <Button type='submit' disabled={save.isPending}>
          {save.isPending ? 'กำลังบันทึก…' : 'บันทึก'}
        </Button>
      </DialogFooter>
    </form>
  )
}
