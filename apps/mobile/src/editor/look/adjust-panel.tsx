import {
  adjustmentsOf,
  type Clip,
  setAdjustmentsForAllClips,
} from '@trimo/core'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import {
  useSelectedClip,
  useSelectedOverlay,
  useTool,
} from '../tools/tool-context'
import { AdjustControls } from './adjust-controls'

export function ClipAdjustPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  return <ClipAdjustControls clip={clip} />
}

export function ClipAdjustControls({ clip }: { clip: Clip }) {
  const { edit } = useTool()
  const adjust = adjustmentsOf(clip)
  return (
    <AdjustControls target={{ kind: 'clip', id: clip.id }} adjust={adjust}>
      <Button
        variant='outline'
        size='sm'
        testID='adjust-apply-all'
        onPress={() => {
          edit((project) => setAdjustmentsForAllClips(project, adjust))
          toast(strings.filters.adjustmentsApplied)
        }}
      >
        <ButtonText>{strings.filters.applyToAll}</ButtonText>
      </Button>
    </AdjustControls>
  )
}

export function OverlayAdjustPanel() {
  const overlay = useSelectedOverlay()
  if (!overlay) return null
  return (
    <AdjustControls
      target={{ kind: 'overlay', id: overlay.id }}
      adjust={adjustmentsOf(overlay)}
    />
  )
}
