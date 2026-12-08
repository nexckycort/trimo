import {
  adjustmentsOf,
  type Clip,
  setAdjustmentsForAllClips,
} from '@trimo/core'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import {
  useLiveSelectedClip,
  useLiveSelectedOverlay,
} from '../tools/tool-hooks'
import { AdjustControls } from './adjust-controls'

export function ClipAdjustPanel() {
  const clip = useLiveSelectedClip()
  if (!clip) return null
  return <ClipAdjustControls clip={clip} />
}

export function ClipAdjustControls({ clip }: { clip: Clip }) {
  const adjust = adjustmentsOf(clip)
  return (
    <AdjustControls target={{ kind: 'clip', id: clip.id }} adjust={adjust}>
      <Button
        variant='outline'
        size='sm'
        onClick={() => {
          edit((project) => setAdjustmentsForAllClips(project, adjust))
          toast(strings.filters.adjustmentsApplied)
        }}
      >
        {strings.filters.applyToAll}
      </Button>
    </AdjustControls>
  )
}

export function OverlayAdjustPanel() {
  const overlay = useLiveSelectedOverlay()
  if (!overlay) return null
  return (
    <AdjustControls
      target={{ kind: 'overlay', id: overlay.id }}
      adjust={adjustmentsOf(overlay)}
    />
  )
}
