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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useSaveTables } from '../data/api'
import { tableStatusLabel } from '../data/constants'
import type { BoothTable, TableStatus, Zone } from '../data/types'

type Props = {
  eventId: string
  open: boolean
  onOpenChange: (o: boolean) => void
  table: BoothTable | null
  zones: Zone[]
}

export function TableFormDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        {props.open && props.table && (
          <TableForm {...props} table={props.table} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function TableForm({
  eventId,
  table,
  zones,
  onOpenChange,
}: Props & { table: BoothTable }) {
  const save = useSaveTables(eventId)
  const [code, setCode] = useState(table.code)
  const [zoneId, setZoneId] = useState(table.zone_id ?? 'none')
  const [price, setPrice] = useState(
    table.price_override == null ? '' : String(table.price_override)
  )
  const [status, setStatus] = useState<TableStatus>(table.status)
  const [note, setNote] = useState(table.note ?? '')
  const zonePrice = zones.find((z) => z.id === zoneId)?.price

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    save.mutate(
      [
        {
          ...table,
          code: code.trim().toUpperCase(),
          zone_id: zoneId === 'none' ? null : zoneId,
          price_override: price === '' ? null : Number(price),
          status,
          note: note || null,
        },
      ],
      {
        onSuccess: () => {
          toast.success(`บันทึก ${code} แล้ว`)
          onOpenChange(false)
        },
      }
    )
  }

  return (
    <form onSubmit={submit} className='grid gap-4'>
      <DialogHeader>
        <DialogTitle>โต๊ะ {table.code}</DialogTitle>
      </DialogHeader>
      <div className='grid grid-cols-2 gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='t-code'>รหัสโต๊ะ</Label>
          <Input
            id='t-code'
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label>โซน</Label>
          <Select value={zoneId} onValueChange={setZoneId}>
            <SelectTrigger className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {zones.map((z) => (
                <SelectItem key={z.id} value={z.id}>
                  {z.name}
                </SelectItem>
              ))}
              <SelectItem value='none'>ไม่มีโซน</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className='grid grid-cols-2 gap-3'>
        <div className='grid gap-2'>
          <Label htmlFor='t-price'>ราคาพิเศษ (ว่าง = ราคาโซน)</Label>
          <Input
            id='t-price'
            type='number'
            min={0}
            placeholder={zonePrice != null ? String(zonePrice) : ''}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <div className='grid gap-2'>
          <Label>สถานะ</Label>
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as TableStatus)}
          >
            <SelectTrigger className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(tableStatusLabel).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {status !== table.status &&
        (table.status === 'held' || table.status === 'booked') && (
          <p className='text-sm text-amber-600'>
            โต๊ะนี้ผูกกับการจองอยู่ ถ้าจะยกเลิกการจอง ให้ไปยกเลิกที่หน้า
            “การจองและสลิป” จะได้ปลดโต๊ะทุกตัวในการจองนั้นพร้อมกัน
          </p>
        )}
      <div className='grid gap-2'>
        <Label htmlFor='t-note'>หมายเหตุ</Label>
        <Textarea
          id='t-note'
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type='submit' disabled={save.isPending}>
          บันทึก
        </Button>
      </DialogFooter>
    </form>
  )
}
