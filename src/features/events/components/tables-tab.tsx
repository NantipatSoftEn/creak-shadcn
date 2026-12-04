import { useMemo, useState } from 'react'
import { Pencil, Rows3, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useDeleteTables, useSaveTables } from '../data/api'
import { baht, tablePrice, tableStatusLabel } from '../data/constants'
import type { BoothTable, TableStatus, Zone } from '../data/types'
import { BulkRowDialog } from './bulk-row-dialog'
import { StatusBadge } from './status-badge'
import { TableFormDialog } from './table-form-dialog'

const naturalSort = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true })

export function TablesTab({
  eventId,
  zones,
  tables,
}: {
  eventId: string
  zones: Zone[]
  tables: BoothTable[]
}) {
  const [q, setQ] = useState('')
  const [zone, setZone] = useState('all')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<BoothTable | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = useSaveTables(eventId)
  const del = useDeleteTables(eventId)

  const rows = useMemo(
    () =>
      tables
        .filter(
          (t) =>
            (zone === 'all' || (t.zone_id ?? 'none') === zone) &&
            (status === 'all' || t.status === status) &&
            t.code.toLowerCase().includes(q.toLowerCase())
        )
        .sort((a, b) => naturalSort(a.code, b.code)),
    [tables, zone, status, q]
  )
  const zoneOf = (id: string | null) => zones.find((z) => z.id === id)
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const sel = tables.filter((t) => selected.has(t.id))
  const locked = sel.filter((t) => t.status === 'held' || t.status === 'booked')

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const setSelStatus = (st: TableStatus) => {
    const target = sel.filter(
      (t) => t.status === 'available' || t.status === 'blocked'
    )
    if (!target.length)
      return toast.error('เปลี่ยนได้เฉพาะโต๊ะที่ว่างหรือปิดไม่ขาย')
    save.mutate(
      target.map((t) => ({ ...t, status: st })),
      { onSuccess: () => toast.success(`อัปเดต ${target.length} โต๊ะ`) }
    )
  }

  // place a new row under everything that already exists
  const origin = {
    x: 40,
    y: tables.length ? Math.max(...tables.map((t) => t.y + t.h)) + 30 : 40,
  }

  return (
    <div className='grid gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <Input
          placeholder='ค้นหารหัส เช่น S24'
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className='h-9 w-44'
        />
        <Select value={zone} onValueChange={setZone}>
          <SelectTrigger className='h-9 w-40'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>ทุกโซน</SelectItem>
            {zones.map((z) => (
              <SelectItem key={z.id} value={z.id}>
                {z.name}
              </SelectItem>
            ))}
            <SelectItem value='none'>ไม่มีโซน</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className='h-9 w-36'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>ทุกสถานะ</SelectItem>
            {Object.entries(tableStatusLabel).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className='ms-auto flex flex-wrap gap-2'>
          {sel.length > 0 && (
            <>
              <Button
                variant='outline'
                size='sm'
                onClick={() => setSelStatus('blocked')}
              >
                ปิดไม่ขาย ({sel.length})
              </Button>
              <Button
                variant='outline'
                size='sm'
                onClick={() => setSelStatus('available')}
              >
                เปิดขาย
              </Button>
              <Button
                variant='destructive'
                size='sm'
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 /> ลบ
              </Button>
            </>
          )}
          <Button size='sm' onClick={() => setBulkOpen(true)}>
            <Rows3 /> สร้างทั้งแถว
          </Button>
        </div>
      </div>

      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-10'>
                <Checkbox
                  checked={allChecked}
                  onCheckedChange={(v) =>
                    setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())
                  }
                  aria-label='เลือกทั้งหมด'
                />
              </TableHead>
              <TableHead>รหัส</TableHead>
              <TableHead>โซน</TableHead>
              <TableHead className='text-end'>ราคา</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className='hidden md:table-cell'>หมายเหตุ</TableHead>
              <TableHead className='w-12' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((t) => {
              const z = zoneOf(t.zone_id)
              return (
                <TableRow
                  key={t.id}
                  data-state={selected.has(t.id) ? 'selected' : undefined}
                >
                  <TableCell>
                    <Checkbox
                      checked={selected.has(t.id)}
                      onCheckedChange={() => toggle(t.id)}
                      aria-label={`เลือก ${t.code}`}
                    />
                  </TableCell>
                  <TableCell className='font-semibold'>{t.code}</TableCell>
                  <TableCell>
                    {z ? (
                      <span className='flex items-center gap-2'>
                        <span
                          className='size-3 rounded-sm'
                          style={{ background: z.color }}
                        />
                        {z.name}
                      </span>
                    ) : (
                      '-'
                    )}
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {baht(tablePrice(t, zones))}
                    {t.price_override != null && (
                      <span className='ms-1 text-xs text-muted-foreground'>
                        *
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={t.status}
                      label={tableStatusLabel[t.status]}
                    />
                  </TableCell>
                  <TableCell className='hidden max-w-48 truncate text-muted-foreground md:table-cell'>
                    {t.note}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant='ghost'
                      size='icon'
                      onClick={() => setEditing(t)}
                      aria-label={`แก้ไข ${t.code}`}
                    >
                      <Pencil />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className='h-20 text-center'>
                  ไม่มีโต๊ะ
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <p className='text-xs text-muted-foreground'>
        แสดง {rows.length} จาก {tables.length} โต๊ะ · * = ราคาพิเศษเฉพาะโต๊ะ
      </p>

      <TableFormDialog
        eventId={eventId}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        table={editing}
        zones={zones}
      />
      <BulkRowDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        zones={zones}
        existingCodes={tables.map((t) => t.code)}
        origin={origin}
        onCreate={async (newRows) => {
          await save.mutateAsync(newRows)
          toast.success(`สร้าง ${newRows.length} โต๊ะแล้ว`)
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`ลบ ${sel.length} โต๊ะ?`}
        desc={
          locked.length
            ? `ลบไม่ได้ เพราะ ${locked.map((t) => t.code).join(', ')} มีการจองอยู่ เอาโต๊ะเหล่านี้ออกจากที่เลือกก่อน`
            : 'โต๊ะจะหายจากผัง กู้คืนไม่ได้'
        }
        confirmText='ลบ'
        cancelBtnText='ยกเลิก'
        destructive
        disabled={locked.length > 0}
        handleConfirm={() =>
          del.mutate(
            sel.map((t) => t.id),
            {
              onSuccess: () => {
                toast.success('ลบแล้ว')
                setSelected(new Set())
                setConfirmDelete(false)
              },
            }
          )
        }
      />
    </div>
  )
}
