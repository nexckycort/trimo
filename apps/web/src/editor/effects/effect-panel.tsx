import {
  EFFECT_KINDS,
  type EffectKind,
  setClipEffect,
  setClipEffectIntensity,
  setEffectForAllClips,
} from '@trimo/core'
import type { ComponentType, SVGProps } from 'react'
import AutoAwesomeIcon from '~icons/material-symbols/auto-awesome'
import BlockIcon from '~icons/material-symbols/block'
import BrokenImageIcon from '~icons/material-symbols/broken-image'
import FlashOnIcon from '~icons/material-symbols/flash-on'
import FlipIcon from '~icons/material-symbols/flip'
import MotionBlurIcon from '~icons/material-symbols/motion-blur'
import TvIcon from '~icons/material-symbols/tv'
import VibrationIcon from '~icons/material-symbols/vibration'
import VignetteIcon from '~icons/material-symbols/vignette'
import ZoomInIcon from '~icons/material-symbols/zoom-in'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip } from '../tools/tool-hooks'

export function EffectPanel() {
  const clip = useLiveSelectedClip()
  if (!clip) return null
  const effect = clip.effect ?? null
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.effects.title}
        value={effect?.kind ?? NONE}
        onValueChange={(value) =>
          edit((project) =>
            setClipEffect(
              project,
              clip.id,
              EFFECT_KINDS.find((kind) => kind === value) ?? null
            )
          )
        }
      >
        <OptionTile value={NONE} label={strings.effects.none}>
          <BlockIcon className='text-muted-foreground' />
        </OptionTile>
        {EFFECT_KINDS.map((kind) => {
          const Icon = ICONS[kind]
          return (
            <OptionTile
              key={kind}
              value={kind}
              label={strings.effects.kinds[kind]}
            >
              <Icon className='text-muted-foreground' />
            </OptionTile>
          )
        })}
      </OptionGrid>
      {effect ? (
        <LiveSlider
          label={strings.effects.intensity}
          value={effect.intensity}
          min={0}
          max={1}
          step={0.01}
          nudge={0.01}
          format={formatPercent}
          change={(project, intensity) =>
            setClipEffectIntensity(project, clip.id, intensity)
          }
        />
      ) : null}
      <Button
        variant='outline'
        size='sm'
        className='self-start'
        onClick={() => edit((project) => setEffectForAllClips(project, effect))}
      >
        {strings.effects.applyToAll}
      </Button>
    </div>
  )
}

const NONE = 'none'

const ICONS: Record<EffectKind, ComponentType<SVGProps<SVGSVGElement>>> = {
  glitch: BrokenImageIcon,
  shake: VibrationIcon,
  flash: FlashOnIcon,
  zoomPulse: ZoomInIcon,
  vhs: TvIcon,
  motionBlur: MotionBlurIcon,
  vignette: VignetteIcon,
  sparkle: AutoAwesomeIcon,
  mirror: FlipIcon,
}
