import {
  evaluateTransform,
  setOverlayVolume,
  setTransformAt,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedOverlay } from '../tools/tool-hooks'
import { useAtPlayhead } from '../tools/use-at-playhead'
import { playheadUs } from '../transport'

export function OverlayOpacityPanel() {
  const overlay = useLiveSelectedOverlay()
  const opacity = useAtPlayhead((timeUs) =>
    overlay ? evaluateTransform(overlay, timeUs).opacity : 0
  )
  if (!overlay) return null
  return (
    <LiveSlider
      label={strings.overlay.opacity}
      value={opacity}
      min={0}
      max={1}
      step={0.01}
      nudge={0.01}
      format={formatPercent}
      change={(project, next) =>
        setTransformAt(project, overlay.id, playheadUs(), { opacity: next })
      }
    />
  )
}

export function OverlayVolumePanel() {
  const overlay = useLiveSelectedOverlay()
  if (!overlay) return null
  return (
    <LiveSlider
      label={strings.overlay.volume}
      value={overlay.volume}
      min={0}
      max={1}
      step={0.01}
      format={formatPercent}
      change={(project, volume) =>
        setOverlayVolume(project, overlay.id, volume)
      }
    />
  )
}
