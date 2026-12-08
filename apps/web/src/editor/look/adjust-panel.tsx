import {
  ADJUSTMENT_KEYS,
  adjustmentRange,
  type Adjustments,
  adjustmentsOf,
  isNeutral,
  type LookTarget,
  resetAdjustments,
  setAdjustment,
} from '@trimo/core'
import RestartAltIcon from '~icons/material-symbols/restart-alt'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import {
  useLiveSelectedClip,
  useLiveSelectedOverlay,
} from '../tools/tool-hooks'
import { LookSlider } from './look-slider'

export function ClipAdjustPanel() {
  const clip = useLiveSelectedClip()
  if (!clip) return null
  return <AdjustPanel kind='clip' id={clip.id} adjust={adjustmentsOf(clip)} />
}

export function OverlayAdjustPanel() {
  const overlay = useLiveSelectedOverlay()
  if (!overlay) return null
  return (
    <AdjustPanel
      kind='overlay'
      id={overlay.id}
      adjust={adjustmentsOf(overlay)}
    />
  )
}

function AdjustPanel({
  kind,
  id,
  adjust,
}: LookTarget & { adjust: Adjustments }) {
  const target = { kind, id }
  return (
    <div className='flex flex-col gap-3'>
      <Button
        variant='outline'
        size='sm'
        className='self-end'
        disabled={isNeutral(adjust)}
        onClick={() => edit((project) => resetAdjustments(project, target))}
      >
        <RestartAltIcon />
        {strings.look.reset}
      </Button>
      {ADJUSTMENT_KEYS.map((key) => (
        <LookSlider
          key={key}
          label={strings.look.adjustments[key]}
          value={adjust[key]}
          range={adjustmentRange(key)}
          change={(project, value) =>
            setAdjustment(project, target, key, value)
          }
        />
      ))}
    </div>
  )
}
