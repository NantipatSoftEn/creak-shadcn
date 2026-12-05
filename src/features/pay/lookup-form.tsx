import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Loader2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLookupBooking } from '@/features/booking/api'

/** Booking no. + phone -> the booking's pay page. Failed tries are rate limited on the server. */
export function LookupForm({ onFound }: { onFound?: () => void }) {
  const [no, setNo] = useState('')
  const [tel, setTel] = useState('')
  const [error, setError] = useState<string | null>(null)
  const lookup = useLookupBooking()
  const navigate = useNavigate()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!no.trim() || !tel.trim()) return setError('กรอกเลขจองและเบอร์โทร')
    lookup.mutate(
      { bookingNo: no, phone: tel.replace(/[\s-]/g, '') },
      {
        onSuccess: (token) => {
          onFound?.()
          navigate({ to: '/pay/$token', params: { token } })
        },
        onError: (err) => setError(err.message),
      }
    )
  }

  return (
    <form onSubmit={submit} className='grid gap-3'>
      <div className='grid grid-cols-2 gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='lk-no'>เลขจอง</Label>
          <Input
            id='lk-no'
            placeholder='MC…'
            autoComplete='off'
            value={no}
            onChange={(e) => setNo(e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='lk-tel'>เบอร์โทรที่ใช้จอง</Label>
          <Input
            id='lk-tel'
            type='tel'
            inputMode='tel'
            value={tel}
            onChange={(e) => setTel(e.target.value)}
          />
        </div>
      </div>
      {error && (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      )}
      <Button type='submit' size='lg' disabled={lookup.isPending}>
        {lookup.isPending ? <Loader2 className='animate-spin' /> : <Search />}
        ค้นหาการจอง
      </Button>
    </form>
  )
}
