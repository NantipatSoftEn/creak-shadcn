// Pure checks on a Slip2Go answer. No Deno or Supabase imports, so it can be tested anywhere.

export type Slip2GoData = {
  transRef?: string
  dateTime?: string
  amount?: number
  receiver?: {
    account?: {
      name?: string | null
      bank?: { account?: string | null } | null
      proxy?: { type?: string | null; account?: string | null } | null
    }
  }
  sender?: { account?: { name?: string | null } }
}

export type Slip2GoResult = {
  code?: string
  message?: string
  data?: Slip2GoData
}

export type Expected = {
  /** exact: the amount still owed. any: installments, any positive amount counts (see judge). */
  amount: number
  amountRule?: 'exact' | 'any'
  accountNo: string | null // the event's receiving account, any format
  accountName: string | null
  notBefore: string // ISO time: transfers before the booking was made don't count
}

/** passed: confirm. failed: the slip itself is wrong. error: could not tell, an admin decides. */
export type Verdict = { status: 'passed' | 'failed' | 'error'; message: string }

// Slip2Go codes that say something about the slip itself (Section 3 of their guide).
const SLIP_OK = new Set(['200000', '200200'])
const SLIP_BAD: Record<string, string> = {
  '200401': 'บัญชีผู้รับในสลิปไม่ใช่บัญชีของงาน',
  '200402': 'ยอดเงินในสลิปไม่ตรงกับยอดที่ต้องชำระ',
  '200403': 'วันเวลาโอนในสลิปไม่ตรงเงื่อนไข',
  '200404': 'ไม่พบรายการโอนนี้ในระบบธนาคาร (สลิปอาจปลอม)',
  '200500': 'สลิปปลอมหรือไม่ถูกต้อง',
  '200501': 'สลิปนี้เคยถูกใช้ไปแล้ว',
  // the picture itself is the problem: no readable slip QR code
  '400001':
    'อ่าน QR บนสลิปไม่ได้ กรุณาส่งรูปสลิปเต็มใบที่ชัด ไม่ครอปหรือแต่งรูป',
  '400002': 'ไฟล์นี้ไม่ใช่รูปสลิปที่อ่านได้ กรุณาส่งรูป JPG หรือ PNG ของสลิป',
}

const TITLES =
  /^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|mr\.?|mrs\.?|ms\.?|miss|บจก\.?|บริษัท|หจก\.?)\s*/i

const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(TITLES, '')
    .replace(/[\s.]+/g, ' ')
    .trim()

/**
 * Banks mask the account on slips, e.g. "xxx-x-x5366-x". Line it up with the real
 * account from the right and compare every digit the bank left visible.
 * Returns null when the two cannot be compared.
 */
export function accountMatches(
  masked: string | null | undefined,
  real: string | null
) {
  if (!masked || !real) return null
  const m = masked.toLowerCase().replace(/[^0-9x]/g, '')
  const r = real.replace(/\D/g, '')
  if (!m || !r || m.length !== r.length) return null
  let shown = 0
  for (let i = 0; i < m.length; i++) {
    if (m[i] === 'x') continue
    shown++
    if (m[i] !== r[i]) return false
  }
  return shown >= 3 ? true : null
}

/** Slips often cut the name short ("สมชาย ใจ"), so compare the first word only. */
export function nameMatches(
  onSlip: string | null | undefined,
  real: string | null
) {
  if (!onSlip || !real) return null
  const a = normName(onSlip).split(' ')[0]
  const b = normName(real).split(' ')[0]
  if (!a || !b) return null
  return a.startsWith(b) || b.startsWith(a)
}

export function judge(
  res: Slip2GoResult,
  want: Expected,
  usedElsewhere: boolean
): Verdict {
  const code = String(res.code ?? '')
  if (code in SLIP_BAD) return { status: 'failed', message: SLIP_BAD[code] }
  if (!SLIP_OK.has(code) || !res.data)
    return {
      status: 'error',
      message:
        `ตรวจสลิปอัตโนมัติไม่สำเร็จ (${code || 'no code'} ${res.message ?? ''})`.trim(),
    }

  const d = res.data
  if (usedElsewhere) return { status: 'failed', message: SLIP_BAD['200501'] }

  if (want.amountRule === 'any') {
    // installments: whatever the slip says is counted (an overpayment goes to admin review)
    if (typeof d.amount !== 'number' || !(d.amount > 0))
      return { status: 'failed', message: 'อ่านยอดเงินในสลิปไม่ได้' }
  } else if (
    typeof d.amount !== 'number' ||
    Math.abs(d.amount - want.amount) > 0.001
  )
    return {
      status: 'failed',
      message: `ยอดในสลิป ${d.amount ?? '?'} บาท ไม่ตรงกับยอดที่ต้องชำระ ${want.amount} บาท`,
    }

  const when = d.dateTime ? Date.parse(d.dateTime) : NaN
  // 10 minutes of slack for clock differences between the bank and us
  if (Number.isNaN(when) || when < Date.parse(want.notBefore) - 10 * 60 * 1000)
    return { status: 'failed', message: 'สลิปนี้โอนก่อนเวลาที่ทำการจอง' }

  const acc = d.receiver?.account
  // A PromptPay ID (phone, citizen ID) is not the account number, so only a match counts there.
  const byAccount =
    accountMatches(acc?.bank?.account, want.accountNo) ??
    (accountMatches(acc?.proxy?.account, want.accountNo) || null)
  if (byAccount === false)
    return { status: 'failed', message: 'บัญชีผู้รับในสลิปไม่ใช่บัญชีของงาน' }
  if (byAccount === null) {
    const byName = nameMatches(acc?.name, want.accountName)
    if (byName === false)
      return { status: 'failed', message: 'ชื่อผู้รับในสลิปไม่ใช่บัญชีของงาน' }
    if (byName === null)
      return {
        status: 'error',
        message:
          'สลิปจริง ยอดตรง แต่ระบบเทียบบัญชีผู้รับไม่ได้ ให้ผู้จัดตรวจเอง',
      }
  }

  return {
    status: 'passed',
    message:
      want.amountRule === 'any'
        ? `สลิปถูกต้อง นับยอด ${d.amount} บาท`
        : 'สลิปถูกต้อง ยืนยันอัตโนมัติ',
  }
}

// ---------------------------------------------------------------- test mode

export type MockMode = 'pass' | 'fail' | 'error'

/**
 * The made-up result a dev-mode request asks for (no Slip2Go call, no quota).
 * Empty, "false" or "off" means a real check. Anything else must be pass, fail or error.
 */
export function mockMode(value: unknown): MockMode | null | 'invalid' {
  const v = (typeof value === 'string' ? value : '').trim().toLowerCase()
  if (!v || v === 'false' || v === 'off') return null
  if (v === 'pass' || v === 'fail' || v === 'error') return v
  return 'invalid'
}

export const MOCK_CODE = 'MOCK'
export const MOCK_LABEL = '[MOCK] '

/**
 * A made-up Slip2Go answer that runs through judge() like a real one.
 * pass: amount, account and time match the booking, so the normal checks pass.
 * fail: Slip2Go's "fake slip" code. error: a code we cannot judge, so an admin decides.
 */
export function mockResult(
  mode: MockMode,
  want: Expected,
  slipId: string,
  now = new Date()
): Slip2GoResult {
  if (mode === 'fail') return { code: '200500', message: 'mock: fake slip' }
  if (mode === 'error')
    return { code: '500500', message: 'mock: Slip2Go unavailable' }
  return {
    code: '200000',
    message: 'mock: slip found',
    data: {
      transRef: `MOCK-${slipId}`,
      dateTime: now.toISOString(),
      amount: want.amount,
      receiver: {
        account: {
          name: want.accountName,
          bank: { account: want.accountNo },
        },
      },
      sender: { account: { name: 'MOCK TESTER' } },
    },
  }
}
