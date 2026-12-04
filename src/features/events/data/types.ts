export type EventStatus = 'draft' | 'open' | 'closed' | 'archived'

export type McEvent = {
  id: string
  name: string
  slug: string
  venue: string | null
  starts_at: string | null
  ends_at: string | null
  status: EventStatus
  hold_minutes: number
  floorplan_url: string | null
  canvas_width: number
  canvas_height: number
  bank_info: string | null
  bank_name: string | null
  bank_account_no: string | null
  bank_account_name: string | null
  power_fee: number
  product_categories: string[]
  /** reply-to for confirmation emails */
  contact_email: string | null
  /** LINE OA id or phone shown in confirmation emails */
  contact_line: string | null
  note: string | null
  created_at: string
}

export type Zone = {
  id: string
  event_id: string
  name: string
  prefix: string
  color: string
  price: number
  sort_order: number
}

export type TableStatus = 'available' | 'held' | 'booked' | 'blocked'

/** A sellable table/booth on the floorplan. */
export type BoothTable = {
  id: string
  event_id: string
  zone_id: string | null
  code: string
  price_override: number | null
  x: number
  y: number
  w: number
  h: number
  rotation: number
  status: TableStatus
  held_until: string | null
  note: string | null
}

export type ShapeKind = 'rect' | 'label'

export type LayoutShape = {
  id: string
  event_id: string
  kind: ShapeKind
  label: string | null
  color: string
  x: number
  y: number
  w: number
  h: number
}

export type BookingStatus =
  | 'pending_payment'
  | 'awaiting_review'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'expired'

export type SlipStatus = 'pending' | 'approved' | 'rejected'

export type PaymentSlip = {
  id: string
  booking_id: string
  image_path: string
  amount: number | null
  transferred_at: string | null
  status: SlipStatus
  reject_reason: string | null
  /** null with status approved: confirmed automatically by Slip2Go */
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
  /** Slip2Go check: null = not checked yet */
  verify_status: SlipVerifyStatus | null
  verify_message: string | null
  trans_ref: string | null
  verified_amount: number | null
  receiver_name: string | null
  receiver_account: string | null
  sender_name: string | null
  verified_at: string | null
}

export type SlipVerifyStatus = 'checking' | 'passed' | 'failed' | 'error'

export type Booking = {
  id: string
  booking_no: string
  event_id: string
  customer_name: string
  phone: string
  email: string | null
  line_id: string | null
  shop_name: string | null
  total_amount: number
  status: BookingStatus
  expires_at: string | null
  customer_note: string | null
  product_category: string | null
  needs_power: boolean
  power_fee: number
  logo_path: string | null
  admin_note: string | null
  confirmed_at: string | null
  /** confirmation email: null = not sent yet */
  confirmation_email_status: 'sent' | 'failed' | null
  confirmation_email_error: string | null
  confirmation_email_sent_at: string | null
  confirmation_email_id: string | null
  created_at: string
}

export type BookingWithDetails = Booking & {
  event: Pick<McEvent, 'id' | 'name'> | null
  booking_tables: {
    price: number
    table:
      | (Pick<BoothTable, 'id' | 'code'> & {
          zone: Pick<Zone, 'name' | 'color'> | null
        })
      | null
  }[]
  payment_slips: PaymentSlip[]
}
