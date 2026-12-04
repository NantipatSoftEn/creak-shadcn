import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useDeleteZone } from '../data/api'
import { baht } from '../data/constants'
import type { BoothTable, Zone } from '../data/types'
import { ZoneFormDialog } from './zone-form-dialog'

export function ZonesTab({
  eventId,
  zones,
  tables,
}: {
  eventId: string
  zones: Zone[]
  tables: BoothTable[]
}) {
  const [editing, setEditing] = useState<Zone | null | 'new'>(null)
  const [deleting, setDeleting] = useState<Zone | null>(null)
  const del = useDeleteZone(eventId)

  return (
    <div className='grid gap-3'>
      <div className='flex justify-end'>
        <Button onClick={() => setEditing('new')}>
          <Plus /> เพิ่มโซน
        </Button>
      </div>
      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>โซน</TableHead>
              <TableHead>อักษรนำ</TableHead>
              <TableHead className='text-end'>ราคา</TableHead>
              <TableHead className='text-end'>โต๊ะ</TableHead>
              <TableHead className='text-end'>ว่าง</TableHead>
              <TableHead className='w-24' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {zones.map((z) => {
              const zt = tables.filter((t) => t.zone_id === z.id)
              return (
                <TableRow key={z.id}>
                  <TableCell>
                    <span className='flex items-center gap-2 font-medium'>
                      <span
                        className='size-4 rounded'
                        style={{ background: z.color }}
                      />
                      {z.name}
                    </span>
                  </TableCell>
                  <TableCell>{z.prefix || '-'}</TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {baht(z.price)}
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {zt.length}
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {zt.filter((t) => t.status === 'available').length}
                  </TableCell>
                  <TableCell className='text-end'>
                    <Button
                      variant='ghost'
                      size='icon'
                      onClick={() => setEditing(z)}
                      aria-label='แก้ไขโซน'
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      onClick={() => setDeleting(z)}
                      aria-label='ลบโซน'
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
            {zones.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className='h-20 text-center'>
                  ยังไม่มีโซน เพิ่มโซนก่อน เช่น โต๊ะ S, โต๊ะ VIP
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <ZoneFormDialog
        eventId={eventId}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        zone={editing === 'new' ? null : editing}
        nextOrder={zones.length}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`ลบโซน ${deleting?.name ?? ''}?`}
        desc='โต๊ะในโซนนี้จะยังอยู่ แต่จะไม่มีโซนและราคาโซน'
        confirmText='ลบโซน'
        cancelBtnText='ยกเลิก'
        destructive
        handleConfirm={() =>
          deleting &&
          del.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('ลบโซนแล้ว')
              setDeleting(null)
            },
          })
        }
      />
    </div>
  )
}
