import {
  LayoutDashboard,
  AudioWaveform,
  Command,
  GalleryVerticalEnd,
  CalendarRange,
  ReceiptText,
  Store,
  ScanLine,
  ShieldCheck,
  MailCheck,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: {
    name: 'Admin',
    email: '',
    avatar: '',
  },
  teams: [
    {
      name: 'MAYUCARD',
      logo: Command,
      plan: 'ระบบจองโต๊ะ',
    },
    {
      name: 'Acme Inc',
      logo: GalleryVerticalEnd,
      plan: 'Enterprise',
    },
    {
      name: 'Acme Corp.',
      logo: AudioWaveform,
      plan: 'Startup',
    },
  ],
  navGroups: [
    {
      title: 'MAYUCARD',
      items: [
        {
          title: 'ภาพรวม',
          url: '/admin',
          icon: LayoutDashboard,
        },
        {
          title: 'งานและผังโต๊ะ',
          url: '/admin/events',
          icon: CalendarRange,
        },
        {
          title: 'การจองและสลิป',
          url: '/admin/bookings',
          icon: ReceiptText,
        },
        {
          title: 'Monitor Slip2Go',
          url: '/admin/slip2go',
          icon: ScanLine,
        },
        {
          title: 'ทดสอบอีเมล',
          url: '/admin/email',
          icon: MailCheck,
        },
        {
          title: 'ผู้ดูแลระบบ',
          url: '/admin/admins',
          icon: ShieldCheck,
        },
        {
          title: 'ดูหน้าจอง',
          url: '/',
          icon: Store,
        },
      ],
    },
  ],
}
