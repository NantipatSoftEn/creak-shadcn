import type {
  BookingStatus,
  EventStatus,
  SlipStatus,
  TableStatus,
} from './types'

export const eventStatusLabel: Record<EventStatus, string> = {
  draft: 'ร่าง',
  open: 'เปิดจอง',
  closed: 'ปิดจอง',
  archived: 'เก็บถาวร',
}

export const tableStatusLabel: Record<TableStatus, string> = {
  available: 'ว่าง',
  held: 'ล็อกรอชำระ',
  booked: 'จองแล้ว',
  blocked: 'ปิดไม่ขาย',
}

export const bookingStatusLabel: Record<BookingStatus, string> = {
  pending_payment: 'รอชำระเงิน',
  awaiting_review: 'รอตรวจสลิป',
  partially_paid: 'ชำระบางส่วน',
  confirmed: 'ยืนยันแล้ว',
  rejected: 'สลิปไม่ผ่าน',
  cancelled: 'ยกเลิก',
  expired: 'หมดเวลา',
}

export const slipStatusLabel: Record<SlipStatus, string> = {
  pending: 'รอตรวจ',
  approved: 'อนุมัติ',
  rejected: 'ไม่ผ่าน',
}

/** Tailwind classes for status badges. */
export const statusTone: Record<string, string> = {
  draft: 'bg-muted text-muted-foreground',
  open: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  closed: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  archived: 'bg-muted text-muted-foreground',
  available: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  held: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  booked: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  blocked: 'bg-muted text-muted-foreground',
  pending_payment: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  awaiting_review: 'bg-violet-500/15 text-violet-700 dark:text-violet-400',
  partially_paid: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  confirmed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  rejected: 'bg-red-500/15 text-red-700 dark:text-red-400',
  cancelled: 'bg-muted text-muted-foreground',
  expired: 'bg-muted text-muted-foreground',
  pending: 'bg-violet-500/15 text-violet-700 dark:text-violet-400',
  approved: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
}

export const baht = (n: number | null | undefined) =>
  n == null ? '-' : `฿${Number(n).toLocaleString('th-TH')}`

export const paymentKindLabel = {
  slip: 'สลิป',
  cash: 'เงินสด / อื่นๆ',
  refund: 'คืนเงิน',
  void: 'ยกเลิกรายการ',
} as const

export const tablePrice = (
  t: { price_override: number | null; zone_id: string | null },
  zones: { id: string; price: number }[]
) => t.price_override ?? zones.find((z) => z.id === t.zone_id)?.price ?? 0

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9ก-๙]+/g, '-')
    .replace(/^-|-$/g, '')

export const ZONE_COLORS = [
  '#d9232a',
  '#ee8a1f',
  '#6a2c9e',
  '#1386c9',
  '#2a9b43',
  '#e11d74',
  '#0f766e',
  '#475569',
]
