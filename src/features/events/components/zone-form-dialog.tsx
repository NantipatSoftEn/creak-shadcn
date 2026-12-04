import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveZone } from '../data/api'
import { ZONE_COLORS } from '../data/constants'
import type { Zone } from '../data/types'

type Props = {
  eventId: string
  open: boolean
  onOpenChange: (o: boolean) => void
  zone?: Zone | null
  nextOrder?: number
}

export function ZoneFormDialog({
  eventId,
  open,
  onOpenChange,
  zone,
  nextOrder = 0,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        {open && (
          <ZoneForm
            eventId={eventId}
            zone={zone}
            nextOrder={nextOrder}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ZoneForm({
  eventId,
  zone,
  nextOrder,
  onDone,
}: {
  eventId: string
  zone?: Zone | null
  nextOrder: number
  onDone: () => void
}) {
  const save = useSaveZone(eventId)
  const [name, setName] = useState(zone?.name ?? '')
  const [prefix, setPrefix] = useState(zone?.prefix ?? '')
  const [price, setPrice] = useState(zone?.price ?? 0)
  const [color, setColor] = useState(
    zone?.color ?? ZONE_COLORS[nextOrder % ZONE_COLORS.length]
  )

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return toast.error('ใส่ชื่อโซนก่อน')
    save.mutate(
      {
        id: zone?.id,
        name: name.trim(),
        prefix: prefix.trim().toUpperCase(),
        price: Number(price) || 0,
        color,
        sort_order: zone?.sort_order ?? nextOrder,
      },
      {
        onSuccess: () => {
          toast.success('บันทึกโซนแล้ว')
          onDone()
        },
      }
    )
  }

  return (
    <form onSubmit={submit} className='grid gap-4'>
      <DialogHeader>
        <DialogTitle>{zone ? 'แก้ไขโซน' : 'เพิ่มโซน'}</DialogTitle>
      </DialogHeader>
      <div className='grid grid-cols-[1fr_7rem] gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='z-name'>ชื่อโซน / ประเภทโต๊ะ</Label>
          <Input
            id='z-name'
            value={name}
            placeholder='โต๊ะ S'
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='z-prefix'>อักษรนำรหัส</Label>
          <Input
            id='z-prefix'
            value={prefix}
            placeholder='S'
            onChange={(e) => setPrefix(e.target.value)}
          />
        </div>
      </div>
      <div className='grid gap-2'>
        <Label htmlFor='z-price'>ราคาต่อโต๊ะ (บาท)</Label>
        <Input
          id='z-price'
          type='number'
          min={0}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
        />
      </div>
      <div className='grid gap-2'>
        <Label>สีบนผัง</Label>
        <div className='flex flex-wrap items-center gap-2'>
          {ZONE_COLORS.map((c) => (
            <button
              key={c}
              type='button'
              aria-label={c}
              onClick={() => setColor(c)}
              className='size-8 rounded-md ring-offset-2 ring-offset-background'
              style={{
                background: c,
                boxShadow: color === c ? `0 0 0 2px ${c}` : undefined,
                outline: color === c ? '2px solid var(--background)' : 'none',
              }}
            />
          ))}
          <Input
            type='color'
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className='h-8 w-14 p-1'
            aria-label='เลือกสีเอง'
          />
        </div>
      </div>
      <DialogFooter>
        <Button type='submit' disabled={save.isPending}>
          บันทึก
        </Button>
      </DialogFooter>
    </form>
  )
}
