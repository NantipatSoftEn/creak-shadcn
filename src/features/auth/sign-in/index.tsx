import { useSearch } from '@tanstack/react-router'
import { ShieldAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { NOT_ADMIN_ERROR, NOT_ADMIN_MESSAGE } from '../admin-auth'
import { AuthLayout } from '../auth-layout'
import { UserAuthForm } from './components/user-auth-form'

export function SignIn() {
  const { redirect, error } = useSearch({ from: '/admin/sign-in' })

  return (
    <AuthLayout>
      <Card className='max-w-sm gap-4'>
        <CardHeader>
          <CardTitle className='text-lg tracking-tight'>
            เข้าสู่ระบบหลังบ้าน
          </CardTitle>
          <CardDescription>
            สำหรับผู้ดูแลระบบเท่านั้น ใช้บัญชี Google ที่ได้รับสิทธิ์แล้ว
          </CardDescription>
        </CardHeader>
        <CardContent className='grid gap-4'>
          {error && (
            <Alert variant='destructive'>
              <ShieldAlert />
              <AlertTitle>
                {error === NOT_ADMIN_ERROR
                  ? NOT_ADMIN_MESSAGE
                  : 'เข้าสู่ระบบไม่สำเร็จ'}
              </AlertTitle>
              {error !== NOT_ADMIN_ERROR && (
                <AlertDescription>{error}</AlertDescription>
              )}
            </Alert>
          )}
          <UserAuthForm redirectTo={redirect} />
        </CardContent>
      </Card>
    </AuthLayout>
  )
}
