import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import {
  CircleAlert,
  CircleCheck,
  Copy,
  ImagePlus,
  Loader2,
  WandSparkles,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { profileOf, useSession } from '@/features/auth/admin-auth'
import type { BoothTable, McEvent, Zone } from '@/features/events/data/types'
import {
  type BookingForm,
  type CreatedBooking,
  friendlyError,
  priceOf,
  useCreateBooking,
} from '../api'
import { DEV_MODE, devFill } from '../dev-fill'
import { DevSlipToggle } from '../dev-slip'
import { SlipForm } from './slip-form'

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  event: McEvent
  tables: BoothTable[]
  zones: Zone[]
  onBooked: () => void
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 8 * 1024 * 1024
const LOGO_MIN = 500

/** Logos show on the table in the plan: big enough, and not a long banner. */
async function checkLogo(f: File) {
  const bmp = await createImageBitmap(f).catch(() => null)
  if (!bmp) return 'เปิดรูปโลโก้ไม่ได้ ลองไฟล์อื่น'
  const { width: w, height: h } = bmp
  bmp.close()
  if (Math.min(w, h) < LOGO_MIN)
    return `โลโก้เล็กไป (${w}×${h} px) ต้องอย่างน้อย ${LOGO_MIN}×${LOGO_MIN} px`
  if (Math.max(w, h) / Math.min(w, h) > 2)
    return `สัดส่วนโลโก้ยาวเกินไป (${w}×${h} px) ใช้ภาพสี่เหลี่ยมจัตุรัสหรือใกล้เคียง`
  return null
}

const baht = (n: number) => n.toLocaleString('th-TH')

const emptyForm = (event: McEvent): BookingForm => ({
  shop_name: '',
  customer_name: '',
  phone: '',
  email: '',
  line_id: '',
  product_category: event.product_categories[0] ?? '',
  needs_power: false,
  note: '',
})

/** Contact details a signed-in customer used last time, kept on this device. */
type SavedContact = Pick<
  BookingForm,
  'shop_name' | 'customer_name' | 'phone' | 'email' | 'line_id'
>
const contactKey = (userId: string) => `mayucard.contact.${userId}`

function loadContact(userId: string): Partial<SavedContact> {
  try {
    return JSON.parse(localStorage.getItem(contactKey(userId)) ?? '{}')
  } catch {
    return {}
  }
}

function saveContact(userId: string, f: BookingForm) {
  const { shop_name, customer_name, phone, email, line_id } = f
  try {
    localStorage.setItem(
      contactKey(userId),
      JSON.stringify({ shop_name, customer_name, phone, email, line_id })
    )
  } catch {
    // storage full or blocked: nothing to remember, booking still works
  }
}

export function CheckoutDialog(props: Props) {
  const [done, setDone] = useState<CreatedBooking | null>(null)
  return (
    <Dialog
      open={props.open}
      onOpenChange={(o) => {
        props.onOpenChange(o)
        if (!o) setDone(null)
      }}
    >
      <DialogContent className='max-h-[92svh] gap-0 overflow-y-auto p-0 sm:max-w-lg'>
        {done ? (
          <Done
            booking={done}
            onClose={() => {
              setDone(null)
              props.onOpenChange(false)
            }}
          />
        ) : (
          props.open && (
            <BookingFormView
              {...props}
              onDone={(b) => {
                setDone(b)
                props.onBooked()
              }}
            />
          )
        )}
      </DialogContent>
    </Dialog>
  )
}

function BookingFormView({
  event,
  tables,
  zones,
  onOpenChange,
  onDone,
}: Props & { onDone: (b: CreatedBooking) => void }) {
  const [f, setF] = useState<BookingForm>(() => emptyForm(event))
  const [slip, setSlip] = useState<File | null>(null)
  const [logo, setLogo] = useState<File | null>(null)
  const [tried, setTried] = useState(false)
  const create = useCreateBooking()
  const { user } = useSession()
  // Signed in with Google: fill empty fields from last booking, then from the Google profile.
  // Done once per account while rendering (not in an effect), so later edits are kept.
  const [filledFor, setFilledFor] = useState<string | null>(null)
  if (user && filledFor !== user.id) {
    setFilledFor(user.id)
    const saved = loadContact(user.id)
    const google = profileOf(user)
    setF((p) => ({
      ...p,
      shop_name: p.shop_name || saved.shop_name || '',
      customer_name: p.customer_name || saved.customer_name || google.name,
      phone: p.phone || saved.phone || '',
      email: p.email || saved.email || google.email,
      line_id: p.line_id || saved.line_id || '',
    }))
  }
  const [filling, setFilling] = useState(false)
  const autoFill = async () => {
    setFilling(true)
    try {
      const d = await devFill(event)
      setF(d.form)
      setSlip(d.slip)
      setLogo(d.logo)
    } finally {
      setFilling(false)
    }
  }
  const set =
    <K extends keyof BookingForm>(k: K) =>
    (v: BookingForm[K]) =>
      setF((p) => ({ ...p, [k]: v }))

  const tablesTotal = tables.reduce((s, t) => s + priceOf(t, zones), 0)
  // electricity is charged once per shop (booking), whatever the number of tables
  const power = f.needs_power ? event.power_fee : 0
  const total = tablesTotal + power
  const phone = f.phone.replace(/[\s-]/g, '')
  const errors = {
    shop_name: !f.shop_name.trim() && 'กรอกชื่อร้านหรือแบรนด์',
    customer_name: !f.customer_name.trim() && 'กรอกชื่อผู้ติดต่อ',
    phone: !/^0\d{8,9}$/.test(phone) && 'เบอร์โทร 10 หลัก เช่น 0812345678',
    email: !/^\S+@\S+\.\S+$/.test(f.email.trim()) && 'กรอกอีเมลให้ถูกต้อง',
    slip: !slip && 'ต้องแนบสลิปก่อนยืนยันการจอง',
  }
  const firstError = Object.values(errors).find(Boolean)
  const err = (k: keyof typeof errors) => tried && errors[k]

  const single = tables.length === 1 ? tables[0] : null
  const singleZone = single && zones.find((z) => z.id === single.zone_id)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (firstError) return toast.error(firstError)
    create.mutate(
      {
        eventId: event.id,
        tableIds: tables.map((t) => t.id),
        form: { ...f, phone, email: f.email.trim() },
        slip: slip!,
        slipAmount: total,
        logo,
      },
      {
        onSuccess: (b) => {
          if (user) saveContact(user.id, { ...f, phone, email: f.email.trim() })
          onDone(b)
        },
        onError: (e) => toast.error(friendlyError(e.message)),
      }
    )
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader className='sticky top-0 z-10 border-b bg-background px-6 pt-6 pb-4 text-start'>
        {DEV_MODE && (
          <button
            type='button'
            title='กรอกข้อมูลทดสอบ (dev mode)'
            aria-label='กรอกข้อมูลทดสอบ'
            onClick={autoFill}
            disabled={filling}
            className='absolute end-12 top-4 rounded-md p-1.5 text-muted-foreground/40 transition hover:bg-muted hover:text-amber-500'
          >
            {filling ? (
              <Loader2 className='size-4 animate-spin' />
            ) : (
              <WandSparkles className='size-4' />
            )}
          </button>
        )}
        <DialogTitle className='text-xl'>
          {single ? `โต๊ะ ${single.code}` : `${tables.length} โต๊ะ`}
        </DialogTitle>
        <DialogDescription>
          {single
            ? `${singleZone?.name ?? ''} · ${baht(tablesTotal)} บาท`
            : tables.map((t) => t.code).join(', ')}
        </DialogDescription>
      </DialogHeader>

      <div className='grid gap-4 px-6 py-5'>
        <Field id='f-shop' label='ชื่อร้าน / แบรนด์' error={err('shop_name')}>
          <Input
            id='f-shop'
            value={f.shop_name}
            onChange={(e) => set('shop_name')(e.target.value)}
            aria-invalid={!!err('shop_name')}
          />
        </Field>
        <div className='grid grid-cols-2 gap-3'>
          <Field id='f-name' label='ผู้ติดต่อ' error={err('customer_name')}>
            <Input
              id='f-name'
              autoComplete='name'
              value={f.customer_name}
              onChange={(e) => set('customer_name')(e.target.value)}
              aria-invalid={!!err('customer_name')}
            />
          </Field>
          <Field id='f-phone' label='เบอร์โทร' error={err('phone')}>
            <Input
              id='f-phone'
              type='tel'
              inputMode='tel'
              autoComplete='tel'
              value={f.phone}
              onChange={(e) => set('phone')(e.target.value)}
              aria-invalid={!!err('phone')}
            />
          </Field>
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <Field id='f-email' label='อีเมล' error={err('email')}>
            <Input
              id='f-email'
              type='email'
              autoComplete='email'
              value={f.email}
              onChange={(e) => set('email')(e.target.value)}
              aria-invalid={!!err('email')}
            />
          </Field>
          <Field id='f-line' label='Line ID' optional>
            <Input
              id='f-line'
              value={f.line_id}
              onChange={(e) => set('line_id')(e.target.value)}
            />
          </Field>
        </div>
        {event.product_categories.length > 0 && (
          <Field id='f-cat' label='ประเภทสินค้า'>
            <Select
              value={f.product_category}
              onValueChange={set('product_category')}
            >
              <SelectTrigger id='f-cat' className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {event.product_categories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {event.power_fee > 0 && (
          <label
            htmlFor='f-power'
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors',
              f.needs_power && 'border-amber-500 bg-amber-500/10'
            )}
          >
            <Checkbox
              id='f-power'
              checked={f.needs_power}
              onCheckedChange={(v) => set('needs_power')(v === true)}
            />
            <Zap className='size-4 text-amber-500' />
            <span className='font-medium'>
              ต้องใช้ไฟฟ้าในบูท (+{baht(event.power_fee)} บาท / ร้าน)
            </span>
          </label>
        )}
        <Field id='f-note' label='หมายเหตุ' optional>
          <Textarea
            id='f-note'
            rows={2}
            placeholder='เช่น ต้องการโต๊ะติดกับร้านเพื่อน'
            value={f.note}
            onChange={(e) => set('note')(e.target.value)}
          />
        </Field>

        <BankBox
          event={event}
          total={total}
          power={power}
          tablesTotal={tablesTotal}
        />

        <FilePick
          id='f-slip'
          label='สลิปโอนเงิน'
          hint='จำเป็น · ไม่แนบสลิปจะจองไม่สำเร็จ'
          placeholder='SLIP'
          file={slip}
          onChange={setSlip}
          error={err('slip')}
        />
        <DevSlipToggle />
        <FilePick
          id='f-logo'
          label='โลโก้ร้าน'
          hint='ไม่บังคับ'
          placeholder='LOGO'
          file={logo}
          onChange={setLogo}
          check={checkLogo}
        />
        <p className='-mt-2 text-xs text-muted-foreground'>
          รองรับ JPG / PNG / WebP · ภาพสี่เหลี่ยมจัตุรัส แนะนำ 1000×1000 px
          (อย่างน้อย {LOGO_MIN}×{LOGO_MIN} px) · โลโก้จะแสดงบนโต๊ะในผัง
        </p>
      </div>

      <div className='sticky bottom-0 grid grid-cols-2 gap-3 border-t bg-background px-6 py-4'>
        <Button
          type='button'
          variant='outline'
          size='lg'
          className='rounded-full'
          onClick={() => onOpenChange(false)}
        >
          ยกเลิก
        </Button>
        <Button
          type='submit'
          size='lg'
          className='rounded-full'
          disabled={create.isPending}
        >
          {create.isPending && <Loader2 className='animate-spin' />}
          ยืนยันการจอง
        </Button>
      </div>
    </form>
  )
}

function Field({
  id,
  label,
  optional,
  error,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  error?: string | false
  children: React.ReactNode
}) {
  return (
    <div className='grid gap-1.5'>
      <Label htmlFor={id}>
        {label}
        {optional ? (
          <span className='font-normal text-muted-foreground'>(ไม่บังคับ)</span>
        ) : (
          <span className='text-destructive'>*</span>
        )}
      </Label>
      {children}
      {error && <p className='text-xs text-destructive'>{error}</p>}
    </div>
  )
}

function BankBox({
  event,
  total,
  power,
  tablesTotal,
}: {
  event: McEvent
  total: number
  power: number
  tablesTotal: number
}) {
  const copy = (text: string, what: string) =>
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`คัดลอก${what}แล้ว`))
      .catch(() => toast.error('คัดลอกไม่ได้'))
  const hasBank = event.bank_account_no || event.bank_name
  return (
    <div className='grid gap-3 rounded-xl border bg-muted/40 p-4'>
      <div className='text-xs text-muted-foreground'>โอนเงินมาที่บัญชี</div>
      {hasBank ? (
        <div className='grid gap-1'>
          <div className='flex flex-wrap items-center gap-2 font-semibold'>
            {event.bank_name}
            {event.bank_account_no && (
              <>
                <span className='font-mono text-lg tracking-wide'>
                  {event.bank_account_no}
                </span>
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='h-7 rounded-full px-3 text-xs'
                  onClick={() =>
                    copy(event.bank_account_no!.replace(/\D/g, ''), 'เลขบัญชี')
                  }
                >
                  <Copy className='size-3' /> คัดลอก
                </Button>
              </>
            )}
          </div>
          {event.bank_account_name && (
            <div className='text-sm text-muted-foreground'>
              ชื่อบัญชี: {event.bank_account_name}
            </div>
          )}
        </div>
      ) : (
        <div className='text-sm whitespace-pre-line'>
          {event.bank_info || 'ผู้จัดยังไม่ได้ใส่เลขบัญชี'}
        </div>
      )}
      <div className='grid gap-1 border-t pt-3 text-sm'>
        <Row label='ค่าโต๊ะ' value={`${baht(tablesTotal)} บาท`} />
        {power > 0 && <Row label='ค่าไฟฟ้า' value={`${baht(power)} บาท`} />}
        <div className='flex items-baseline justify-between pt-1'>
          <span className='font-medium'>ยอดที่ต้องโอน</span>
          <span className='flex items-center gap-2'>
            <span className='text-2xl font-bold tabular-nums'>
              {baht(total)}
            </span>
            บาท
            <button
              type='button'
              aria-label='คัดลอกยอดเงิน'
              className='text-muted-foreground hover:text-foreground'
              onClick={() => copy(String(total), 'ยอดเงิน')}
            >
              <Copy className='size-3.5' />
            </button>
          </span>
        </div>
      </div>
    </div>
  )
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className='flex justify-between text-muted-foreground'>
    <span>{label}</span>
    <span className='tabular-nums'>{value}</span>
  </div>
)

function FilePick({
  id,
  label,
  hint,
  placeholder,
  file,
  onChange,
  error,
  check,
}: {
  id: string
  label: string
  hint: string
  placeholder: string
  file: File | null
  onChange: (f: File | null) => void
  error?: string | false
  /** extra check on the picked file; returns an error message or null */
  check?: (f: File) => Promise<string | null>
}) {
  // the preview follows the file, so a file set from outside (auto-fill) shows too
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url]
  )
  const pick = async (f: File | null) => {
    if (f && !IMAGE_TYPES.includes(f.type))
      return toast.error('รองรับเฉพาะ JPG, PNG หรือ WebP')
    if (f && f.size > MAX_BYTES) return toast.error('ไฟล์ใหญ่เกิน 8MB')
    const problem = f && check ? await check(f) : null
    if (problem) return toast.error(problem)
    onChange(f)
  }
  return (
    <div className='grid gap-2'>
      <Label htmlFor={id}>
        {label}{' '}
        <span className='font-normal text-muted-foreground'>({hint})</span>
      </Label>
      <label
        htmlFor={id}
        className={cn(
          'flex cursor-pointer items-center gap-4 rounded-xl border border-dashed p-3 transition-colors hover:bg-muted/50',
          error && 'border-destructive bg-destructive/5'
        )}
      >
        <span className='flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/40 text-xs tracking-widest text-muted-foreground'>
          {url ? (
            <img src={url} alt='' className='size-full object-cover' />
          ) : (
            placeholder
          )}
        </span>
        <span className='min-w-0 flex-1 text-sm'>
          {file ? (
            <>
              <span className='block truncate font-medium'>{file.name}</span>
              <span className='text-xs text-muted-foreground'>
                {(file.size / 1024 / 1024).toFixed(1)} MB · แตะเพื่อเปลี่ยน
              </span>
            </>
          ) : (
            <span className='flex items-center gap-2 text-muted-foreground'>
              <ImagePlus className='size-4' /> เลือกรูป
            </span>
          )}
        </span>
        {file && (
          <button
            type='button'
            className='text-xs text-muted-foreground underline'
            onClick={(e) => {
              e.preventDefault()
              pick(null)
            }}
          >
            ลบ
          </button>
        )}
      </label>
      <input
        id={id}
        type='file'
        accept={IMAGE_TYPES.join(',')}
        className='sr-only'
        onChange={(e) => {
          pick(e.target.files?.[0] ?? null)
          e.target.value = ''
        }}
      />
      {error && <p className='text-xs text-destructive'>{error}</p>}
    </div>
  )
}

function Done({
  booking,
  onClose,
}: {
  booking: CreatedBooking
  onClose: () => void
}) {
  // the latest check: the first slip's, or a resent slip's
  const [check, setCheck] = useState(booking.verify)
  const confirmed = check?.confirmed === true
  const cancelled = check?.cancelled === true
  const rejected = check?.rejected === true && !cancelled
  const failed = check?.result === 'failed'
  const until = check?.retry_until
    ? format(new Date(check.retry_until), 'HH:mm')
    : null
  return (
    <div className='grid justify-items-center gap-3 px-6 py-10 text-center'>
      {failed ? (
        <CircleAlert className='size-16 text-destructive' />
      ) : (
        <CircleCheck className='size-16 text-emerald-500' />
      )}
      <DialogTitle className='text-xl'>
        {confirmed
          ? 'ยืนยันการจองแล้ว'
          : cancelled
            ? 'การจองถูกยกเลิก'
            : rejected
            ? 'สลิปไม่ผ่านการตรวจ'
            : 'ส่งการจองเรียบร้อย'}
      </DialogTitle>
      <DialogDescription>
        {confirmed
          ? 'ระบบตรวจสลิปผ่านแล้ว โต๊ะเป็นของคุณ'
          : cancelled
            ? `${check!.message} ส่งสลิปไม่ผ่านครบ 3 ครั้ง ระบบจึงยกเลิกการจองและปล่อยโต๊ะแล้ว ถ้ายังต้องการโต๊ะ กรุณาจองใหม่`
            : rejected
            ? `ส่งสลิปใหม่ได้เลย โต๊ะยังล็อกไว้ให้${until ? `ถึง ${until} น.` : 'ชั่วคราว'} ถ้าเลยเวลานี้โต๊ะจะหลุด`
            : failed
              ? `สลิปยังไม่ผ่าน: ${check!.message} ผู้จัดจะตรวจอีกครั้ง ระหว่างนี้โต๊ะยังล็อกไว้ให้คุณ`
              : 'ผู้จัดจะตรวจสลิปและยืนยันการจองให้ ระหว่างนี้โต๊ะถูกล็อกไว้ให้คุณแล้ว'}
      </DialogDescription>
      <div className='rounded-xl border bg-muted/40 px-6 py-3'>
        <div className='text-xs text-muted-foreground'>เลขจองของคุณ</div>
        <div className='font-mono text-2xl font-bold'>{booking.booking_no}</div>
        <div className='text-sm text-muted-foreground'>
          ยอด {baht(booking.total_amount)} บาท
        </div>
      </div>
      {rejected && (
        <div className='w-full text-start'>
          <SlipForm
            key={check?.retry_until ?? 'first'}
            bookingNo={booking.booking_no}
            phone={booking.phone}
            amount={booking.total_amount}
            initialFailure={
              check?.attempts_left != null
                ? `${check.message} (ส่งได้อีก ${check.attempts_left} ครั้ง)`
                : check!.message
            }
            onDone={setCheck}
          />
        </div>
      )}
      {!confirmed && !rejected && !cancelled && (
        <p className='text-xs text-muted-foreground'>
          เก็บเลขจองไว้ ถ้าสลิปไม่ผ่านจะใช้เลขนี้ส่งสลิปใหม่
        </p>
      )}
      <Button
        variant={rejected ? 'ghost' : 'default'}
        className='mt-2 rounded-full px-8'
        onClick={onClose}
      >
        {rejected ? 'ปิด แล้วส่งสลิปทีหลัง' : 'เสร็จสิ้น'}
      </Button>
    </div>
  )
}
