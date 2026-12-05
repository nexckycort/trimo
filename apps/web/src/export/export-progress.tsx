import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { remainingSeconds } from './export-time'

export function ExportProgress({
  started,
  fraction,
  cancelling,
  onCancel,
}: {
  started: number
  fraction: number
  cancelling: boolean
  onCancel: () => void
}) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(
      () => setElapsed(Math.floor((performance.now() - started) / 1000)),
      1000
    )
    return () => window.clearInterval(timer)
  }, [started])
  const remaining = remainingSeconds(elapsed, fraction)
  const percent = Math.floor(fraction * 100)
  return (
    <>
      <p className='font-medium'>{strings.export.exporting(percent)}</p>
      <ExportMeter percent={percent} />
      <div className='flex justify-between gap-3 text-sm text-muted-foreground'>
        <span>{strings.webExport.elapsed(clock(elapsed))}</span>
        <span>
          {strings.webExport.remaining(
            remaining === null ? '—' : clock(remaining)
          )}
        </span>
      </div>
      <Button
        className='justify-self-end'
        variant='outline'
        disabled={cancelling}
        onClick={onCancel}
      >
        {cancelling ? strings.webExport.cancelling : strings.webProjects.cancel}
      </Button>
    </>
  )
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function ExportMeter({ percent }: { percent: number }) {
  return (
    <progress
      aria-label={strings.export.title}
      max={100}
      value={percent}
      className='h-2 w-full rounded-full accent-primary'
    />
  )
}
