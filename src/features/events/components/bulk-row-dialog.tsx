import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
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
import type { Zone } from '../data/types'
import {
  type BulkRowOptions,
  buildRow,
  defaultBulkRow,
  nextNumber,
} from './bulk-row'

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  zones: Zone[]
  existingCodes: string[]
  /** Where to start the row on the canvas. */
  origin?: { x: number; y: number }
  onCreate: (rows: ReturnType<typeof buildRow>) => void | Promise<void>
}

export function BulkRowDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        {props.open && <BulkRowForm {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function BulkRowForm({
  zones,
  existingCodes,
  origin,
  onCreate,
  onOpenChange,
}: Props) {
  const first = zones[0]
  const [o, setO] = useState<BulkRowOptions>(() => ({
    ...defaultBulkRow,
    ...origin,
    zoneId: first?.id ?? null,
    prefix: first?.prefix || defaultBulkRow.prefix,
    start: nextNumber(existingCodes, first?.prefix || defaultBulkRow.prefix),
  }))
  const set = <K extends keyof BulkRowOptions>(k: K, v: BulkRowOptions[K]) =>
    setO((p) => ({ ...p, [k]: v }))
  const rows = useMemo(() => buildRow(o), [o])
  const clash = rows.filter((r) => existingCodes.includes(r.code))
  const [busy, setBusy] = useState(false)

  const num = (k: keyof BulkRowOptions) => ({
    type: 'number' as const,
    value: o[k] as number,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      set(k, Number(e.target.value) as never),
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rows.length) return
    if (clash.length)
      return toast.error(`รหัสซ้ำ: ${clash.map((c) => c.code).join(', ')}`)
    setBusy(true)
    try {
      await onCreate(rows)
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className='grid gap-4'>
      <DialogHeader>
        <DialogTitle>สร้างโต๊ะทั้งแถว</DialogTitle>
        <DialogDescription>
          เช่น S01–S10 ในครั้งเดียว แล้วค่อยลากปรับตำแหน่งบนผัง
        </DialogDescription>
      </DialogHeader>
      <div className='grid gap-2'>
        <Label>โซน</Label>
        <Select
          value={o.zoneId ?? 'none'}
          onValueChange={(v) => {
            const z = zones.find((x) => x.id === v)
            setO((p) => ({
              ...p,
              zoneId: z?.id ?? null,
              prefix: z?.prefix || p.prefix,
              start: nextNumber(existingCodes, z?.prefix || p.prefix),
            }))
          }}
        >
          <SelectTrigger className='w-full'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {zones.map((z) => (
              <SelectItem key={z.id} value={z.id}>
                <span
                  className='size-3 rounded-sm'
                  style={{ background: z.color }}
                />
                {z.name}
              </SelectItem>
            ))}
            <SelectItem value='none'>ไม่มีโซน</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className='grid grid-cols-4 gap-3'>
        <Field label='อักษรนำ'>
          <Input
            value={o.prefix}
            onChange={(e) => set('prefix', e.target.value.toUpperCase())}
          />
        </Field>
        <Field label='เริ่มที่เลข'>
          <Input min={0} {...num('start')} />
        </Field>
        <Field label='จำนวน'>
          <Input min={1} max={200} {...num('count')} />
        </Field>
        <Field label='จำนวนหลัก'>
          <Input min={1} max={4} {...num('digits')} />
        </Field>
      </div>
      <div className='grid grid-cols-4 gap-3'>
        <Field label='กว้าง'>
          <Input min={5} {...num('w')} />
        </Field>
        <Field label='สูง'>
          <Input min={5} {...num('h')} />
        </Field>
        <Field label='ระยะห่าง'>
          <Input min={0} {...num('gap')} />
        </Field>
        <Field label='ทิศทาง'>
          <Select
            value={o.direction}
            onValueChange={(v) =>
              set('direction', v as BulkRowOptions['direction'])
            }
          >
            <SelectTrigger className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='horizontal'>แนวนอน</SelectItem>
              <SelectItem value='vertical'>แนวตั้ง</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className='grid grid-cols-4 gap-3'>
        <Field label='ตำแหน่ง X'>
          <Input {...num('x')} />
        </Field>
        <Field label='ตำแหน่ง Y'>
          <Input {...num('y')} />
        </Field>
      </div>
      <p className='text-sm text-muted-foreground'>
        จะได้ {rows.length} โต๊ะ:{' '}
        <b className='text-foreground'>
          {rows[0]?.code}
          {rows.length > 1 && ` – ${rows[rows.length - 1].code}`}
        </b>
        {clash.length > 0 && (
          <span className='text-destructive'>
            {' '}
            (ซ้ำกับที่มีอยู่ {clash.length} รหัส)
          </span>
        )}
      </p>
      <DialogFooter>
        <Button type='submit' disabled={busy || !rows.length}>
          สร้าง {rows.length} โต๊ะ
        </Button>
      </DialogFooter>
    </form>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className='grid gap-1.5'>
      <Label className='text-xs'>{label}</Label>
      {children}
    </div>
  )
}
