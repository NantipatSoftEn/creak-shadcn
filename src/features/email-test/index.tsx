import { useState } from 'react'
import { format } from 'date-fns'
import {
  Info,
  Loader2,
  MailWarning,
  Monitor,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useSession } from '@/features/auth/admin-auth'
import { AdminPage } from '@/features/events/components/admin-page'
import { bookingStatusLabel } from '@/features/events/data/constants'
import type { BookingStatus } from '@/features/events/data/types'
import {
  defaultTemplates,
  type EmailLog,
  type EmailTemplateId,
  useBookingOptions,
  useEmailPreview,
  useEmailStatus,
  useTestEmail,
} from './api'

const dt = (s?: string | null) =>
  s ? format(new Date(s), 'd MMM yyyy HH:mm:ss') : '-'

const verified = (s?: string) => s === 'verified'

export function EmailTest() {
  const [bookingId, setBookingId] = useState<string | null>(null)
  const [template, setTemplate] = useState<EmailTemplateId>('mayucard7')
  return (
    <AdminPage
      title='ทดสอบอีเมล'
      desc='สถานะโดเมนใน Resend ดูตัวอย่างอีเมลยืนยันการจอง ส่งทดสอบ และดูประวัติการส่ง'
    >
      <RedirectBanner />
      <div className='grid gap-4 lg:grid-cols-2'>
        <DomainCard />
        <TestSendCard
          bookingId={bookingId}
          onBooking={setBookingId}
          template={template}
          onTemplate={setTemplate}
        />
      </div>
      <PreviewCard bookingId={bookingId} template={template} />
      <LogsCard />
    </AdminPage>
  )
}

/* ------------------------------------------------------------ redirect */

function RedirectBanner() {
  const { data } = useEmailStatus()
  if (!data?.redirect_to) return null
  return (
    <Alert
      variant='destructive'
      className='mb-4 border-destructive bg-destructive/10'
    >
      <ShieldAlert />
      <AlertTitle>อีเมลทุกฉบับถูกส่งไปที่ {data.redirect_to}</AlertTitle>
      <AlertDescription>
        EMAIL_REDIRECT_TO เปิดอยู่ ลูกค้าจะไม่ได้รับอีเมลจริง หัวเรื่องจะขึ้นต้นด้วย [ถึง:
        อีเมลจริง] ลบ secret นี้ก่อนเปิดให้ลูกค้าจริงจอง
      </AlertDescription>
    </Alert>
  )
}

/* ------------------------------------------------------------ domain */

function DomainCard() {
  const { data, isLoading, isFetching, error, refetch } = useEmailStatus()
  const d = data?.domain

  return (
    <Card>
      <CardHeader className='flex flex-row items-start justify-between gap-2'>
        <div className='grid gap-1.5'>
          <CardTitle>โดเมน {data?.domain_name ?? 'event.impiko.com'}</CardTitle>
          <CardDescription>
            ผู้ส่ง: {data?.from ?? '-'} · รีเฟรชเองทุก 1 นาที
          </CardDescription>
        </div>
        <Button
          size='sm'
          variant='outline'
          onClick={() => refetch()}
          disabled={isFetching}
        >
          {isFetching ? <Loader2 className='animate-spin' /> : <RefreshCw />}
          รีเฟรช
        </Button>
      </CardHeader>
      <CardContent className='grid gap-4'>
        {isLoading && <Skeleton className='h-40' />}
        {error && (
          <Alert variant='destructive'>
            <ShieldAlert />
            <AlertTitle>เรียก send-booking-email ไม่ได้</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
        {data?.domain_error && (
          <Alert variant='destructive'>
            <MailWarning />
            <AlertTitle>อ่านสถานะโดเมนไม่ได้</AlertTitle>
            <AlertDescription>{data.domain_error}</AlertDescription>
          </Alert>
        )}
        {data && (
          <div className='grid grid-cols-2 gap-3'>
            <div className='rounded-md border p-2'>
              <div className='text-xs text-muted-foreground'>สถานะโดเมน</div>
              <div
                className={cn(
                  'flex items-center gap-1 font-semibold',
                  verified(d?.status)
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                )}
              >
                {verified(d?.status) ? (
                  <ShieldCheck className='size-4' />
                ) : (
                  <ShieldAlert className='size-4' />
                )}
                {d?.status ?? '-'}
              </div>
            </div>
            <div className='rounded-md border p-2'>
              <div className='text-xs text-muted-foreground'>ส่งวันนี้</div>
              <div
                className={cn(
                  'font-semibold tabular-nums',
                  data.today_sent >= data.daily_limit * 0.8 &&
                    'text-destructive'
                )}
              >
                {data.today_sent} / {data.daily_limit} ฉบับ
              </div>
            </div>
          </div>
        )}
        {d?.records && d.records.length > 0 && (
          <div className='overflow-x-auto rounded-md border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ประเภท</TableHead>
                  <TableHead>ชื่อ</TableHead>
                  <TableHead>ค่า</TableHead>
                  <TableHead>สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.records.map((r, i) => (
                  <TableRow key={i}>
                    <TableCell className='whitespace-nowrap'>
                      {r.record} · {r.type}
                    </TableCell>
                    <TableCell className='font-mono text-xs break-all'>
                      {r.name}
                    </TableCell>
                    <TableCell className='max-w-56 font-mono text-xs break-all'>
                      {r.priority != null && `${r.priority} `}
                      {r.value}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={verified(r.status) ? 'default' : 'outline'}
                        className={cn(
                          verified(r.status)
                            ? 'bg-emerald-600 text-white'
                            : 'border-amber-500 text-amber-700 dark:text-amber-400'
                        )}
                      >
                        {verified(r.status) ? 'verified' : r.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------ test send */

function BookingPicker({
  value,
  onChange,
}: {
  value: string | null
  onChange: (id: string) => void
}) {
  const { data, isLoading } = useBookingOptions()
  return (
    <Select value={value ?? undefined} onValueChange={onChange}>
      <SelectTrigger className='w-full'>
        <SelectValue placeholder={isLoading ? 'กำลังโหลด…' : 'เลือกการจอง'} />
      </SelectTrigger>
      <SelectContent>
        {data?.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.booking_no} · {b.shop_name || b.customer_name}
            {b.event ? ` · ${b.event.name}` : ''} (
            {bookingStatusLabel[b.status as BookingStatus] ?? b.status})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function TemplatePicker({
  value,
  onChange,
}: {
  value: EmailTemplateId
  onChange: (id: EmailTemplateId) => void
}) {
  const { data } = useEmailStatus()
  const options = data?.templates?.length ? data.templates : defaultTemplates
  return (
    <Select value={value} onValueChange={(v) => onChange(v as EmailTemplateId)}>
      <SelectTrigger className='w-full'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function TestSendCard({
  bookingId,
  onBooking,
  template,
  onTemplate,
}: {
  bookingId: string | null
  onBooking: (id: string) => void
  template: EmailTemplateId
  onTemplate: (id: EmailTemplateId) => void
}) {
  const { user } = useSession()
  const [to, setTo] = useState<string | null>(null)
  const address = to ?? user?.email ?? ''
  const send = useTestEmail()
  // shares the cache with PreviewCard, so no extra request
  const preview = useEmailPreview(bookingId, template)
  const missing = preview.data?.missing ?? []

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!bookingId) return toast.error('เลือกการจองก่อน')
    if (!address.trim()) return toast.error('ใส่อีเมลปลายทาง')
    send.mutate(
      { bookingId, to: address.trim(), template },
      {
        onSuccess: (r) =>
          r.ok
            ? toast.success(`ส่งทดสอบไปที่ ${r.to} แล้ว`)
            : toast.error(r.error ?? 'ส่งไม่สำเร็จ'),
        onError: (err) => toast.error(err.message),
      }
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>ส่งอีเมลทดสอบ</CardTitle>
        <CardDescription>
          ใช้ข้อมูลการจองจริง หัวเรื่องขึ้นต้นด้วย [ทดสอบ] ไม่เปลี่ยนสถานะอีเมลของการจอง
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className='grid gap-4'>
          <div className='grid gap-2'>
            <Label>แบบอีเมล</Label>
            <TemplatePicker value={template} onChange={onTemplate} />
            <p className='flex items-start gap-1.5 text-xs text-muted-foreground'>
              <Info className='mt-0.5 size-3.5 shrink-0' />
              อีเมลจริงที่ส่งถึงลูกค้ายังใช้แบบเดิม จนกว่าจะสั่งเปลี่ยน
            </p>
          </div>
          <div className='grid gap-2'>
            <Label>การจอง</Label>
            <BookingPicker value={bookingId} onChange={onBooking} />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='email-to'>ส่งไปที่</Label>
            <Input
              id='email-to'
              type='email'
              value={address}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          {missing.length > 0 && (
            <Alert className='border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>
              <TriangleAlert />
              <AlertDescription className='text-inherit'>
                ข้อมูลที่ต้องใช้ยังไม่ครบ: {missing.join(', ')}
              </AlertDescription>
            </Alert>
          )}
          <Button
            type='submit'
            disabled={send.isPending || !bookingId || missing.length > 0}
          >
            {send.isPending ? <Loader2 className='animate-spin' /> : <Send />}
            ส่งทดสอบ
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------ preview */

const previewWidths = {
  mobile: { label: 'มือถือ', px: 375, icon: Smartphone },
  desktop: { label: 'เดสก์ท็อป', px: 600, icon: Monitor },
} as const

function PreviewCard({
  bookingId,
  template,
}: {
  bookingId: string | null
  template: EmailTemplateId
}) {
  const { data, isFetching, error } = useEmailPreview(bookingId, template)
  const [width, setWidth] = useState<keyof typeof previewWidths>('mobile')
  return (
    <Card>
      <CardHeader className='flex flex-row flex-wrap items-start justify-between gap-2'>
        <div className='grid gap-1.5'>
          <CardTitle>ตัวอย่างอีเมล</CardTitle>
          {!bookingId && (
            <CardDescription>เลือกการจองเพื่อดูตัวอย่าง</CardDescription>
          )}
        </div>
        <div className='flex gap-1' role='group' aria-label='ความกว้างตัวอย่าง'>
          {(Object.keys(previewWidths) as (keyof typeof previewWidths)[]).map(
            (k) => {
              const w = previewWidths[k]
              const Icon = w.icon
              return (
                <Button
                  key={k}
                  type='button'
                  size='sm'
                  variant={width === k ? 'default' : 'outline'}
                  aria-pressed={width === k}
                  onClick={() => setWidth(k)}
                >
                  <Icon />
                  {w.label} {w.px}px
                </Button>
              )
            }
          )}
        </div>
      </CardHeader>
      <CardContent className='grid gap-3'>
        {data && !isFetching && (
          <div className='rounded-md border bg-muted/40 px-3 py-2 text-sm'>
            <span className='text-muted-foreground'>หัวเรื่อง: </span>
            <span className='font-medium break-words'>{data.subject}</span>
          </div>
        )}
        {data && !isFetching && data.missing.length > 0 && (
          <Alert className='border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>
            <TriangleAlert />
            <AlertDescription className='text-inherit'>
              ข้อมูลที่ต้องใช้ยังไม่ครบ: {data.missing.join(', ')}
            </AlertDescription>
          </Alert>
        )}
        {isFetching && <Skeleton className='h-96' />}
        {error && (
          <Alert variant='destructive'>
            <ShieldAlert />
            <AlertTitle>สร้างตัวอย่างไม่ได้</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
        {data && !isFetching && (
          <div className='overflow-x-auto'>
            <iframe
              title='ตัวอย่างอีเมล'
              sandbox=''
              srcDoc={data.html}
              style={{ width: previewWidths[width].px }}
              className='mx-auto block h-[720px] max-w-none rounded-md border bg-white'
            />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------ logs */

const kindLabel: Record<EmailLog['kind'], string> = {
  confirmation: 'ยืนยันอัตโนมัติ',
  resend: 'ส่งอีกครั้ง',
  test: 'ทดสอบ',
  partial: 'รับชำระบางส่วน',
}

function LogsCard() {
  const { data, isLoading } = useEmailStatus()
  return (
    <Card>
      <CardHeader>
        <CardTitle>ส่งล่าสุด 20 ฉบับ</CardTitle>
        <CardDescription>
          วันนี้ส่งแล้ว {data?.today_sent ?? 0} / {data?.daily_limit ?? 100} ฉบับ
          (โควตาฟรีของ Resend ต่อวัน)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <Skeleton className='h-40' />}
        {data && data.logs.length === 0 && (
          <p className='text-sm text-muted-foreground'>ยังไม่มีการส่งอีเมล</p>
        )}
        {data && data.logs.length > 0 && (
          <div className='overflow-x-auto rounded-md border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>เวลา</TableHead>
                  <TableHead>ประเภท</TableHead>
                  <TableHead>การจอง</TableHead>
                  <TableHead>ส่งถึง</TableHead>
                  <TableHead>ผล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className='whitespace-nowrap'>
                      {dt(l.created_at)}
                    </TableCell>
                    <TableCell>{kindLabel[l.kind]}</TableCell>
                    <TableCell>{l.booking?.booking_no ?? '-'}</TableCell>
                    <TableCell className='text-xs'>
                      {l.to_email ?? '-'}
                      {l.intended_email && l.intended_email !== l.to_email && (
                        <div className='text-muted-foreground'>
                          (ตั้งใจส่ง {l.intended_email})
                        </div>
                      )}
                    </TableCell>
                    <TableCell className='max-w-72'>
                      {l.status === 'sent' ? (
                        <span className='font-medium text-emerald-700 dark:text-emerald-400'>
                          ส่งแล้ว
                        </span>
                      ) : (
                        <span className='text-destructive'>
                          ไม่สำเร็จ: {l.error}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
