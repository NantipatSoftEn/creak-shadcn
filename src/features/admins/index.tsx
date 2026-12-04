import { useState } from 'react'
import { z } from 'zod'
import { format } from 'date-fns'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { th } from 'date-fns/locale'
import { Loader2, Trash2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { AdminPage } from '@/features/events/components/admin-page'
import { useAddAdmin, useAdmins, useMyAdminEmail, useRemoveAdmin } from './api'

const formSchema = z.object({
  email: z.email({ error: 'กรอกอีเมลให้ถูกต้อง' }),
})

export function Admins() {
  return (
    <AdminPage
      title='ผู้ดูแลระบบ'
      desc='อีเมล Google ที่เข้าหลังบ้านได้ เพิ่มอีเมลไว้ก่อน แล้วให้เจ้าของอีเมลเข้าสู่ระบบด้วย Google'
    >
      <div className='grid gap-6'>
        <AddAdminCard />
        <AdminTable />
      </div>
    </AdminPage>
  )
}

function AddAdminCard() {
  const add = useAddAdmin()
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '' },
  })

  function onSubmit({ email }: z.infer<typeof formSchema>) {
    add.mutate(email, {
      onSuccess: (row) => {
        toast.success(`เพิ่ม ${row.email} เป็นผู้ดูแลระบบแล้ว`)
        form.reset()
      },
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>เพิ่มผู้ดูแลระบบ</CardTitle>
        <CardDescription>
          ต้องเป็นอีเมลที่ใช้เข้าสู่ระบบด้วย Google
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className='flex flex-col gap-2 sm:flex-row sm:items-start'
          >
            <FormField
              control={form.control}
              name='email'
              render={({ field }) => (
                <FormItem className='flex-1'>
                  <FormControl>
                    <Input
                      type='email'
                      autoComplete='off'
                      placeholder='name@gmail.com'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' disabled={add.isPending}>
              {add.isPending ? (
                <Loader2 className='animate-spin' />
              ) : (
                <UserPlus />
              )}
              เพิ่ม
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}

function AdminTable() {
  const { data: admins, isLoading } = useAdmins()
  const { data: me } = useMyAdminEmail()
  const remove = useRemoveAdmin()
  const [target, setTarget] = useState<string | null>(null)
  const onlyOne = (admins?.length ?? 0) <= 1

  if (isLoading) return <Skeleton className='h-40 w-full' />

  return (
    <>
      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>อีเมล</TableHead>
              <TableHead>เพิ่มเมื่อ</TableHead>
              <TableHead className='w-0' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins?.map((a) => {
              const isMe = a.email === me
              const disabled = isMe || onlyOne
              return (
                <TableRow key={a.email}>
                  <TableCell className='font-medium'>
                    {a.email}
                    {isMe && (
                      <Badge variant='secondary' className='ms-2'>
                        คุณ
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {format(new Date(a.created_at), 'd MMM yyyy HH:mm', {
                      locale: th,
                    })}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='text-destructive'
                      disabled={disabled}
                      title={
                        isMe
                          ? 'ลบสิทธิ์ของตัวเองไม่ได้'
                          : onlyOne
                            ? 'ต้องมีแอดมินอย่างน้อย 1 คน'
                            : 'ลบสิทธิ์'
                      }
                      aria-label={`ลบสิทธิ์ ${a.email}`}
                      onClick={() => setTarget(a.email)}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
            {admins?.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className='text-center text-muted-foreground'
                >
                  ยังไม่มีผู้ดูแลระบบ
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => !open && setTarget(null)}
        title='ลบสิทธิ์ผู้ดูแลระบบ'
        desc={`${target ?? ''} จะเข้าหลังบ้านไม่ได้อีก ต้องการลบสิทธิ์ใช่ไหม`}
        confirmText='ลบสิทธิ์'
        cancelBtnText='ยกเลิก'
        destructive
        isLoading={remove.isPending}
        handleConfirm={() => {
          if (!target) return
          remove.mutate(target, {
            onSuccess: () => {
              toast.success(`ลบสิทธิ์ ${target} แล้ว`)
              setTarget(null)
            },
          })
        }}
      />
    </>
  )
}
