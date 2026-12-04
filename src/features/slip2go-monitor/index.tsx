import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import {
  ImageUp,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminPage } from '@/features/events/components/admin-page'
import { baht } from '@/features/events/data/constants'
import {
  type Slip2GoCall,
  type VerifyCall,
  useRecentChecks,
  useSlip2GoAccount,
  useSlip2GoMock,
  useTestSlip,
} from './api'

const dt = (s?: string | null) =>
  s ? format(new Date(s), 'd MMM yyyy HH:mm:ss') : '-'
const num = (n?: number | null) => (n == null ? '-' : n.toLocaleString('th-TH'))

/** Below this many slips left, the page warns that the package is running out. */
const LOW_SLIPS = 50

export function Slip2GoMonitor() {
  return (
    <AdminPage
      title='Monitor Slip2Go'
      desc='ดูสถานะแพ็กเกจ ทดสอบตรวจสลิป และดูผลตรวจอัตโนมัติล่าสุด'
    >
      <MockBanner />
      <div className='grid gap-4 lg:grid-cols-2'>
        <AccountCard />
        <TestSlipCard />
      </div>
      <RecentChecksCard />
    </AdminPage>
  )
}

/* ------------------------------------------------------------ test mode */

/** Loud warning while SLIP2GO_ALLOW_MOCK is on, so test mode is not left on for real customers. */
function MockBanner() {
  const { data } = useSlip2GoMock()
  if (!data?.allowed) return null
  return (
    <Alert
      variant='destructive'
      className='mb-4 border-destructive bg-destructive/10'
    >
      <ShieldAlert />
      <AlertTitle>โหมดทดสอบเปิดอยู่: SLIP2GO_ALLOW_MOCK=true</AlertTitle>
      <AlertDescription>
        ปุ่ม DEV บนฟอร์มจองเลือกผลตรวจสลิปเองได้โดยไม่ส่งไป Slip2Go
        ผลตรวจแบบนี้ขึ้นต้นด้วย [MOCK] ใครก็ขอผลปลอมได้ขณะที่เปิดอยู่
        ลบ secret นี้ก่อนเปิดให้ลูกค้าจริงจอง
      </AlertDescription>
    </Alert>
  )
}

/* ------------------------------------------------------------ account */

function AccountCard() {
  const { data, isLoading, isFetching, error, refetch } = useSlip2GoAccount()
  const a = data?.body?.data
  const ok = data && String(data.body?.code) === '200001'
  const low = a?.estimatedQuotaSlip != null && a.estimatedQuotaSlip < LOW_SLIPS

  return (
    <Card>
      <CardHeader className='flex flex-row items-start justify-between gap-2'>
        <div className='grid gap-1.5'>
          <CardTitle>บัญชี Slip2Go</CardTitle>
          <CardDescription>
            GET /api/account/info · รีเฟรชเองทุก 5 นาที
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
            <AlertTitle>เรียก Slip2Go ไม่ได้</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
        {data && !ok && (
          <Alert variant='destructive'>
            <ShieldAlert />
            <AlertTitle>
              Slip2Go ตอบ {String(data.body?.code ?? data.httpStatus)}
            </AlertTitle>
            <AlertDescription>
              {String(data.body?.message ?? '')}
            </AlertDescription>
          </Alert>
        )}
        {a && (
          <>
            {low && (
              <Alert variant='destructive'>
                <ShieldAlert />
                <AlertTitle>โควตาใกล้หมด</AlertTitle>
                <AlertDescription>
                  ตรวจได้อีกประมาณ {num(a.estimatedQuotaSlip)} สลิป
                  ถ้าหมดสลิปจะรอแอดมินตรวจเอง
                </AlertDescription>
              </Alert>
            )}
            <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
              <Stat label='ร้าน' value={a.shopName ?? '-'} />
              <Stat label='แพ็กเกจ' value={a.package ?? '-'} />
              <Stat label='หมดอายุ' value={dt(a.packageExpiredDate)} />
              <Stat
                label='ตรวจได้อีก (สลิป)'
                value={num(a.estimatedQuotaSlip)}
                tone={low ? 'text-destructive' : undefined}
              />
              <Stat label='Token ต่อสลิป' value={num(a.tokenPerSlip)} />
              <Stat label='เครดิต' value={num(a.creditRemaining)} />
            </div>
            <Meter label='Token' left={a.tokenRemaining} total={a.tokenLimit} />
            <Meter
              label='โควตาสร้าง QR'
              left={a.quotaQrRemaining}
              total={a.quotaQrLimit}
            />
            <div className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'>
              <span>
                ต่ออายุอัตโนมัติ: {a.autoRenewalPackage ? 'เปิด' : 'ปิด'}
              </span>
              <span>
                ใช้เครดิตเมื่อ token หมด: {a.checkSlipByCredit ? 'เปิด' : 'ปิด'}
              </span>
            </div>
          </>
        )}
        {data && <CallMeta call={data} />}
      </CardContent>
    </Card>
  )
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: string
}) {
  return (
    <div className='rounded-md border p-2'>
      <div className='text-xs text-muted-foreground'>{label}</div>
      <div className={cn('truncate font-semibold tabular-nums', tone)}>
        {value}
      </div>
    </div>
  )
}

function Meter({
  label,
  left,
  total,
}: {
  label: string
  left?: number
  total?: number
}) {
  const pct = total
    ? Math.max(0, Math.min(100, ((left ?? 0) / total) * 100))
    : 0
  return (
    <div className='grid gap-1 text-sm'>
      <div className='flex justify-between'>
        <span>{label}</span>
        <span className='text-muted-foreground tabular-nums'>
          เหลือ {num(left)} / {num(total)}
        </span>
      </div>
      <div className='h-2 overflow-hidden rounded-full bg-muted'>
        <div
          className={cn(
            'h-full rounded-full',
            pct < 15 ? 'bg-destructive' : 'bg-emerald-500'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ test a slip */

function TestSlipCard() {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [accountNo, setAccountNo] = useState('')
  const [accountName, setAccountName] = useState('')
  const test = useTestSlip()

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>ทดสอบตรวจสลิป</CardTitle>
        <CardDescription>
          POST /api/verify-slip/qr-image/info · ใช้ token จริง 1 ครั้งต่อการตรวจ
          ไม่บันทึกอะไรและไม่ยืนยันการจอง
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className='grid gap-3'
          onSubmit={(e) => {
            e.preventDefault()
            if (file) test.mutate({ file, amount, accountNo, accountName })
          }}
        >
          <label
            htmlFor='s2g-file'
            className='flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-3 text-sm text-muted-foreground hover:bg-muted/50'
          >
            {preview ? (
              <img
                src={preview}
                alt='สลิปที่จะทดสอบ'
                className='max-h-56 rounded object-contain'
              />
            ) : (
              <>
                <ImageUp className='size-6' />
                แตะเพื่อเลือกรูปสลิป
              </>
            )}
          </label>
          <input
            id='s2g-file'
            type='file'
            accept='image/jpeg,image/png,image/webp'
            className='sr-only'
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              setFile(f)
              setPreview(f ? URL.createObjectURL(f) : null)
              test.reset()
            }}
          />
          <p className='text-xs text-muted-foreground'>
            ใส่ยอดที่คาดไว้ถ้าอยากเห็นว่าระบบจองจะตัดสินสลิปนี้อย่างไร
            (ไม่บังคับ)
          </p>
          <div className='grid gap-3 sm:grid-cols-3'>
            <Field id='s2g-amt' label='ยอดที่ต้องชำระ'>
              <Input
                id='s2g-amt'
                type='number'
                inputMode='decimal'
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field id='s2g-acc' label='เลขบัญชีผู้รับ'>
              <Input
                id='s2g-acc'
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
              />
            </Field>
            <Field id='s2g-name' label='ชื่อบัญชีผู้รับ'>
              <Input
                id='s2g-name'
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
              />
            </Field>
          </div>
          <Button type='submit' disabled={!file || test.isPending}>
            {test.isPending && <Loader2 className='animate-spin' />}
            ตรวจสลิปนี้
          </Button>
        </form>
        {test.error && (
          <Alert variant='destructive' className='mt-4'>
            <ShieldAlert />
            <AlertTitle>ตรวจไม่ได้</AlertTitle>
            <AlertDescription>{test.error.message}</AlertDescription>
          </Alert>
        )}
        {test.data && <VerifyResult call={test.data} />}
      </CardContent>
    </Card>
  )
}

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: React.ReactNode
}) {
  return (
    <div className='grid gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  )
}

const verdictLook = {
  passed: {
    icon: ShieldCheck,
    tone: 'text-emerald-600',
    text: 'ผ่าน ระบบจะยืนยันการจองให้',
  },
  failed: { icon: ShieldAlert, tone: 'text-destructive', text: 'ไม่ผ่าน' },
  error: {
    icon: ShieldQuestion,
    tone: 'text-amber-600',
    text: 'ตัดสินไม่ได้ รอแอดมิน',
  },
} as const

function VerifyResult({ call }: { call: VerifyCall }) {
  const d = call.body?.data
  const v = call.verdict ? verdictLook[call.verdict.status] : null
  return (
    <div className='mt-4 grid gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <code className='rounded bg-muted px-2 py-0.5 font-semibold'>
          {String(call.body?.code ?? '-')}
        </code>
        <span>{String(call.body?.message ?? '')}</span>
      </div>
      {call.verdict && v && (
        <div className={cn('flex items-start gap-2 text-sm', v.tone)}>
          <v.icon className='mt-0.5 size-4 shrink-0' />
          <span>
            <b>ระบบจอง: {v.text}</b> · {call.verdict.message}
          </span>
        </div>
      )}
      {d && (
        <dl className='grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm'>
          <dt className='text-muted-foreground'>ยอด</dt>
          <dd className='font-semibold'>{baht(d.amount)}</dd>
          <dt className='text-muted-foreground'>เวลาโอน</dt>
          <dd>{dt(d.dateTime)}</dd>
          <dt className='text-muted-foreground'>ผู้รับ</dt>
          <dd>
            {d.receiver?.account?.name ?? '-'} ·{' '}
            {d.receiver?.bank?.name ?? d.receiver?.bank?.id ?? ''}{' '}
            {d.receiver?.account?.bank?.account ??
              d.receiver?.account?.proxy?.account ??
              ''}
          </dd>
          <dt className='text-muted-foreground'>ผู้โอน</dt>
          <dd>
            {d.sender?.account?.name ?? '-'} ·{' '}
            {d.sender?.bank?.name ?? d.sender?.bank?.id ?? ''}{' '}
            {d.sender?.account?.bank?.account ?? ''}
          </dd>
          <dt className='text-muted-foreground'>เลขอ้างอิง</dt>
          <dd className='font-mono break-all'>{d.transRef ?? '-'}</dd>
          <dt className='text-muted-foreground'>referenceId</dt>
          <dd className='font-mono break-all'>{d.referenceId ?? '-'}</dd>
        </dl>
      )}
      <CallMeta call={call} />
    </div>
  )
}

/** HTTP status, time, which auth header worked, and the raw answer. */
function CallMeta({ call }: { call: Slip2GoCall }) {
  return (
    <details className='rounded-md border text-sm'>
      <summary className='cursor-pointer px-3 py-2 text-muted-foreground'>
        Response ดิบ · {call.endpoint} · HTTP {call.httpStatus} · {call.ms} ms ·
        Authorization: {call.auth}
      </summary>
      <pre className='max-h-96 overflow-auto border-t bg-muted/40 p-3 text-xs'>
        {JSON.stringify(call.body, null, 2)}
      </pre>
    </details>
  )
}

/* ------------------------------------------------------------ recent checks */

const statusLook = {
  passed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  failed: 'bg-destructive/15 text-destructive',
  error: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  checking: 'bg-muted text-muted-foreground',
} as const

const statusText = {
  passed: 'ผ่าน',
  failed: 'ไม่ผ่าน',
  error: 'ตรวจไม่ได้',
  checking: 'กำลังตรวจ',
} as const

function RecentChecksCard() {
  const { data = [], isLoading, error } = useRecentChecks()
  return (
    <Card>
      <CardHeader>
        <CardTitle>ผลตรวจอัตโนมัติล่าสุด</CardTitle>
        <CardDescription>
          30 สลิปล่าสุดที่ระบบจองส่งให้ Slip2Go ตรวจ · อัปเดตทุก 30 วินาที
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <Skeleton className='h-32' />}
        {error && <p className='text-sm text-destructive'>{error.message}</p>}
        {!isLoading && !error && data.length === 0 && (
          <p className='text-sm text-muted-foreground'>
            ยังไม่มีสลิปที่ตรวจอัตโนมัติ
          </p>
        )}
        {data.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เวลา</TableHead>
                <TableHead>เลขจอง</TableHead>
                <TableHead>ผล</TableHead>
                <TableHead className='text-end'>ยอดสลิป / ต้องชำระ</TableHead>
                <TableHead>รายละเอียด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className='text-xs whitespace-nowrap'>
                    {dt(r.verified_at)}
                  </TableCell>
                  <TableCell className='font-mono text-xs'>
                    {r.booking?.booking_no ?? '-'}
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        'rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap',
                        statusLook[r.verify_status]
                      )}
                    >
                      {statusText[r.verify_status]}
                      {r.verify_code ? ` · ${r.verify_code}` : ''}
                    </span>
                    {r.status === 'approved' && r.reviewed_by == null && (
                      <div className='mt-1 text-xs text-emerald-700 dark:text-emerald-400'>
                        ยืนยันโดย Slip2Go
                      </div>
                    )}
                  </TableCell>
                  <TableCell className='text-end text-xs whitespace-nowrap tabular-nums'>
                    {baht(r.verified_amount)} / {baht(r.booking?.total_amount)}
                  </TableCell>
                  <TableCell className='max-w-80 text-xs'>
                    {r.verify_message ?? '-'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
