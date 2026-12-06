import { useSelector } from '@tanstack/react-store'
import { cutoutFeatherOf, removeCutout, setCutoutFeather } from '@trimo/core'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { cancelDerivedJob, derivedJobs } from '../derived-jobs'
import { edit } from '../editor-store'
import { LookSlider } from '../look/look-slider'
import { useLiveSelectedOverlay } from '../tools/tool-hooks'
import { offerCutout, startCutout } from './cutout-job'

export function CutoutPanel() {
  const overlay = useLiveSelectedOverlay()
  const overlayId = overlay?.id
  const untouched = overlay !== undefined && overlay.cutout === undefined
  const progress = useSelector(derivedJobs, (jobs) =>
    overlayId === undefined ? undefined : jobs[overlayId]
  )
  useEffect(() => {
    if (overlayId && untouched) offerCutout(overlayId)
  }, [overlayId, untouched])
  if (!overlay) return null
  const active = overlay.cutout != null
  return (
    <div className='flex flex-col gap-4'>
      {progress === undefined ? (
        <label className='flex items-center justify-between gap-3 text-sm'>
          {strings.cutout.removeBackground}
          <input
            type='checkbox'
            role='switch'
            checked={active}
            onChange={(event) => {
              if (event.target.checked) void startCutout(overlay.id)
              else edit((project) => removeCutout(project, overlay.id))
            }}
            className='size-4 accent-primary'
          />
        </label>
      ) : (
        <CutoutProgress overlayId={overlay.id} progress={progress} />
      )}
      <LookSlider
        label={strings.look.feather}
        value={cutoutFeatherOf(overlay)}
        range='unit'
        disabled={!active}
        change={(project, feather) =>
          setCutoutFeather(project, overlay.id, feather)
        }
      />
    </div>
  )
}

function CutoutProgress({
  overlayId,
  progress,
}: {
  overlayId: string
  progress: number
}) {
  const percent = Math.round(progress * 100)
  return (
    <div className='flex items-center gap-3'>
      <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
        <span className='truncate text-xs text-muted-foreground'>
          {strings.cutout.finding}
        </span>
        <div
          role='progressbar'
          aria-label={strings.cutout.finding}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className='h-1 overflow-hidden rounded-full bg-muted'
        >
          <div
            className='h-full origin-left bg-primary transition-transform'
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
      </div>
      <Button
        variant='outline'
        size='sm'
        onClick={() => cancelDerivedJob(overlayId)}
      >
        {strings.common.cancel}
      </Button>
    </div>
  )
}
