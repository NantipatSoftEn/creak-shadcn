import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DEV_MODE } from './dev-fill'

/** What the dev toggle asks verify-slip to do instead of calling Slip2Go. */
export type DevSlipMock = 'pass' | 'fail' | 'error'

const KEY = 'dev-slip-mock'
const choices: { value: DevSlipMock | null; label: string }[] = [
  { value: null, label: 'Slip2Go จริง' },
  { value: 'pass', label: 'ผ่าน' },
  { value: 'fail', label: 'ไม่ผ่าน' },
  { value: 'error', label: 'รอแอดมิน' },
]

/**
 * The result picked in the dev toggle, or null for a real check. Always null when
 * VITE_DEV_MODE is off. The server only honours it when SLIP2GO_ALLOW_MOCK=true.
 */
export function devSlipMock(): DevSlipMock | null {
  if (!DEV_MODE) return null
  const v = localStorage.getItem(KEY)
  return v === 'pass' || v === 'fail' || v === 'error' ? v : null
}

/** Dev mode only: pick a made-up slip result so testing uses no Slip2Go quota. */
export function DevSlipToggle({ className }: { className?: string }) {
  const [value, setValue] = useState(devSlipMock)
  if (!DEV_MODE) return null
  const pick = (v: DevSlipMock | null) => {
    if (v) localStorage.setItem(KEY, v)
    else localStorage.removeItem(KEY)
    setValue(v)
  }
  return (
    <div
      className={cn(
        'grid gap-1.5 rounded-lg border border-dashed border-amber-500/60 bg-amber-500/5 p-2 text-xs',
        className
      )}
    >
      <div className='flex items-center gap-1.5 font-medium text-amber-600'>
        <FlaskConical className='size-3.5' />
        DEV · ผลตรวจสลิป (ไม่เสียโควตา Slip2Go)
      </div>
      <div className='flex flex-wrap gap-1'>
        {choices.map((c) => (
          <button
            key={c.label}
            type='button'
            onClick={() => pick(c.value)}
            aria-pressed={value === c.value}
            className={cn(
              'rounded-md border px-2 py-1 transition',
              value === c.value
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'bg-background hover:bg-muted'
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  )
}
