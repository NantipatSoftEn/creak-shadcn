import { useEffect, useState } from 'react'
import { ImageUp, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { friendlyError, useSubmitSlip } from '../api'

type Props = {
  bookingNo?: string
  phone?: string
  amount?: number
  onDone: () => void
}

/** Upload a transfer slip for a booking. Asks for booking no. and phone when not given. */
export function SlipForm({ bookingNo, phone, amount, onDone }: Props) {
  const [no, setNo] = useState(bookingNo ?? '')
  const [tel, setTel] = useState(phone ?? '')
  const [amt, setAmt] = useState(amount != null ? String(amount) : '')
  const [when, setWhen] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const submit = useSubmitSlip()

  // free the preview URL when it changes or the form closes
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return toast.error('กรุณาแนบรูปสลิป')
    if (file.size > 8 * 1024 * 1024) return toast.error('รูปใหญ่เกิน 8MB')
    submit.mutate(
      {
        bookingNo: no,
        phone: tel.replace(/[\s-]/g, ''),
        file,
        amount: amt ? Number(amt) : null,
        transferredAt: when ? new Date(when).toISOString() : null,
      },
      {
        onSuccess: () => {
          toast.success('ส่งสลิปแล้ว รอผู้จัดตรวจสอบ')
          onDone()
        },
        onError: (err) => toast.error(friendlyError(err.message)),
      }
    )
  }

  return (
    <form onSubmit={send} className='grid gap-3'>
      {!bookingNo && (
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-2'>
            <Label htmlFor='sl-no'>เลขจอง</Label>
            <Input
              id='sl-no'
              placeholder='MC…'
              value={no}
              onChange={(e) => setNo(e.target.value)}
            />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor='sl-tel'>เบอร์โทรที่ใช้จอง</Label>
            <Input
              id='sl-tel'
              type='tel'
              value={tel}
              onChange={(e) => setTel(e.target.value)}
            />
          </div>
        </div>
      )}
      <label
        htmlFor='sl-file'
        className='flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-3 text-sm text-muted-foreground hover:bg-muted/50'
      >
        {preview ? (
          <img
            src={preview}
            alt='ตัวอย่างสลิป'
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
        id='sl-file'
        type='file'
        accept='image/*'
        className='sr-only'
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          setFile(f)
          setPreview(f ? URL.createObjectURL(f) : null)
        }}
      />
      <div className='grid grid-cols-2 gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='sl-amt'>ยอดที่โอน (บาท)</Label>
          <Input
            id='sl-amt'
            type='number'
            inputMode='decimal'
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='sl-when'>เวลาโอน</Label>
          <Input
            id='sl-when'
            type='datetime-local'
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </div>
      </div>
      <Button type='submit' size='lg' disabled={submit.isPending}>
        {submit.isPending && <Loader2 className='animate-spin' />}
        ส่งสลิป
      </Button>
    </form>
  )
}
