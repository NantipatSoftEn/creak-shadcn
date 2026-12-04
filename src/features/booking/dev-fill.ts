import type { McEvent } from '@/features/events/data/types'
import type { BookingForm } from './api'

/** Set VITE_DEV_MODE=true in .env to show the auto-fill button on the booking form. */
export const DEV_MODE = import.meta.env.VITE_DEV_MODE === 'true'

const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]
const digits = (n: number) =>
  Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('')

const SHOPS = [
  'Dragon Hoard TCG',
  'ร้านการ์ดลุงหมี',
  'Pika Corner',
  'Mana Vault',
  'Holo Rare Shop',
  'บ้านการ์ดสะสม',
  'Booster Box BKK',
  'Mythic Den',
]
const FIRST = [
  'สมชาย',
  'สุภาพร',
  'ณัฐวุฒิ',
  'กมลชนก',
  'ธนพล',
  'ปิยะนุช',
  'วีรภัทร',
  'ศุภมาส',
]
const LAST = ['ใจดี', 'รักการ์ด', 'สายสะสม', 'มั่นคง', 'ทองดี', 'แสงทอง']
const NOTES = [
  '',
  'เช่น ต้องการโต๊ะติดกับร้านเพื่อน',
  'ขอโต๊ะใกล้ทางเข้า',
  'มาถึงก่อนเวลาเปิดงาน 1 ชั่วโมง',
]

/** Local test images live in public/dev-fixtures (gitignored); a drawn image stands in when missing. */
async function fixture(name: string, type: string, label: string) {
  try {
    const res = await fetch(`/dev-fixtures/${name}`)
    if (res.ok && res.headers.get('content-type')?.startsWith('image/')) {
      return new File([await res.blob()], name, { type })
    }
  } catch {
    // fall through to the drawn image
  }
  const c = document.createElement('canvas')
  c.width = 600
  c.height = 800
  const g = c.getContext('2d')!
  g.fillStyle = `hsl(${Math.random() * 360} 60% 45%)`
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#fff'
  g.font = 'bold 64px sans-serif'
  g.textAlign = 'center'
  g.fillText(label, 300, 420)
  const blob = await new Promise<Blob>((r) =>
    c.toBlob((b) => r(b!), 'image/png')
  )
  return new File([blob], name.replace(/\.\w+$/, '.png'), { type: 'image/png' })
}

/** Fresh random test data each call, so repeated bookings don't look identical. */
export async function devFill(event: McEvent) {
  const tag = digits(4)
  const form: BookingForm = {
    shop_name: `${pick(SHOPS)} #${tag}`,
    customer_name: `${pick(FIRST)} ${pick(LAST)}`,
    phone: `0${pick(['6', '8', '9'])}${digits(8)}`,
    email: `test+${tag}@example.com`,
    line_id: Math.random() < 0.7 ? `test_${tag}` : '',
    product_category: pick(
      event.product_categories.length ? event.product_categories : ['']
    ),
    needs_power: Math.random() < 0.5,
    note: pick(NOTES),
  }
  const [slip, logo] = await Promise.all([
    fixture('slip.jpg', 'image/jpeg', 'SLIP'),
    fixture('logo.png', 'image/png', 'LOGO'),
  ])
  return { form, slip, logo }
}
