import { cn } from '@/lib/utils'

const buildTime = new Date(__APP_BUILD_TIME__).toLocaleString('th-TH', {
  timeZone: 'Asia/Bangkok',
  dateStyle: 'short',
  timeStyle: 'short',
})

/** Small muted label showing which build is live; hover for the build time. */
export function AppVersion({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'font-mono text-[11px] text-muted-foreground/70 select-all',
        className
      )}
      title={`build ${buildTime} (เวลาไทย)`}
    >
      v{__APP_VERSION__} · {__APP_COMMIT__}
    </span>
  )
}
