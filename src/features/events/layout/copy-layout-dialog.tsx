import { useState } from 'react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useCopyLayout, useEvents } from '../data/api'

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  targetEventId: string
  onCopied: () => void | Promise<void>
}

export function CopyLayoutDialog({
  open,
  onOpenChange,
  targetEventId,
  onCopied,
}: Props) {
  const { data: events = [] } = useEvents()
  const copy = useCopyLayout()
  const [from, setFrom] = useState<string>('')
  const sources = events.filter((e) => e.id !== targetEventId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>คัดลอกผังจากงานอื่น</DialogTitle>
          <DialogDescription>
            โซน ราคา โต๊ะ และกรอบต่างๆ ของงานนี้จะถูกแทนที่ด้วยของงานต้นทาง
            ทำได้เฉพาะงานที่ยังไม่มีการจอง
          </DialogDescription>
        </DialogHeader>
        <Select value={from} onValueChange={setFrom}>
          <SelectTrigger className='w-full'>
            <SelectValue placeholder='เลือกงานต้นทาง' />
          </SelectTrigger>
          <SelectContent>
            {sources.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {sources.length === 0 && (
          <p className='text-sm text-muted-foreground'>ยังไม่มีงานอื่น</p>
        )}
        <DialogFooter>
          <Button
            variant='destructive'
            disabled={!from || copy.isPending}
            onClick={() =>
              copy.mutate(
                { from, to: targetEventId },
                {
                  onSuccess: async (n) => {
                    await onCopied()
                    toast.success(`คัดลอกแล้ว ${n} โต๊ะ`)
                    onOpenChange(false)
                  },
                }
              )
            }
          >
            แทนที่ผังของงานนี้
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
