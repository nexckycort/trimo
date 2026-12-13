import {
  ClipAnimationKind,
  type ClipAnimationPhase,
  clipAnimationWindows,
  DEFAULT_CLIP_ANIMATION_US,
  layoutClips,
  MAX_CLIP_ANIMATION_US,
  MIN_CLIP_ANIMATION_US,
  setClipAnimation,
  US_PER_SECOND,
} from '@trimo/core'
import { useState } from 'react'
import ArrowBackIcon from '~icons/material-symbols/arrow-back'
import ArrowDownwardIcon from '~icons/material-symbols/arrow-downward'
import ArrowForwardIcon from '~icons/material-symbols/arrow-forward'
import ArrowUpwardIcon from '~icons/material-symbols/arrow-upward'
import BlockIcon from '~icons/material-symbols/block'
import GradientIcon from '~icons/material-symbols/gradient'
import PlayIcon from '~icons/material-symbols/play-arrow'
import RotateRightIcon from '~icons/material-symbols/rotate-right'
import ZoomInIcon from '~icons/material-symbols/zoom-in'
import ZoomOutIcon from '~icons/material-symbols/zoom-out'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit, editorStore } from '../editor-store'
import {
  animationPreviewRange,
  previewAnimation,
} from '../tools/animation-preview'
import { formatSeconds } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip } from '../tools/tool-hooks'

export function ClipAnimationPanel() {
  const clip = useLiveSelectedClip()
  const [phase, setPhase] = useState<ClipAnimationPhase>('in')
  if (!clip) return null
  const animation = (phase === 'in' ? clip.animIn : clip.animOut) ?? null
  const durationUs = animation?.durationUs ?? DEFAULT_CLIP_ANIMATION_US
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.clipAnimation.title}
        value={phase}
        onValueChange={(value) => {
          if (value === 'in' || value === 'out') setPhase(value)
        }}
        className='w-full'
      >
        <ToggleGroupItem value='in'>{strings.clipAnimation.in}</ToggleGroupItem>
        <ToggleGroupItem value='out'>
          {strings.clipAnimation.out}
        </ToggleGroupItem>
      </ToggleGroup>
      <OptionGrid
        aria-label={
          phase === 'in' ? strings.clipAnimation.in : strings.clipAnimation.out
        }
        value={animation?.kind ?? NONE}
        onValueChange={(value) => {
          const kind = ClipAnimationKind.literals.find(
            (literal) => literal === value
          )
          edit((project) =>
            setClipAnimation(
              project,
              clip.id,
              phase,
              kind ? { kind, durationUs } : null
            )
          )
        }}
      >
        {OPTIONS.map((option) => {
          const Icon = OPTION_ICONS[option]
          return (
            <OptionTile
              key={option}
              value={option}
              label={strings.clipAnimation.kinds[option]}
            >
              <Icon />
            </OptionTile>
          )
        })}
      </OptionGrid>
      <div className='flex flex-col gap-1.5'>
        <span className='text-xs font-medium text-muted-foreground'>
          {strings.clipAnimation.duration}
        </span>
        <div className='flex items-center gap-2'>
          <div className='min-w-0 flex-1'>
            <LiveSlider
              label={strings.clipAnimation.duration}
              value={durationUs / US_PER_SECOND}
              min={MIN_CLIP_ANIMATION_US / US_PER_SECOND}
              max={MAX_CLIP_ANIMATION_US / US_PER_SECOND}
              step={0.1}
              disabled={!animation}
              format={formatSeconds}
              change={(project, seconds) =>
                animation
                  ? setClipAnimation(project, clip.id, phase, {
                      kind: animation.kind,
                      durationUs: seconds * US_PER_SECOND,
                    })
                  : project
              }
            />
          </div>
          <Button
            variant='outline'
            size='icon'
            disabled={!animation}
            aria-label={strings.clipAnimation.preview}
            onClick={() => previewClip(clip.id, phase)}
          >
            <PlayIcon />
          </Button>
        </div>
      </div>
    </div>
  )
}

const previewClip = (clipId: string, phase: ClipAnimationPhase) => {
  const placed = layoutClips(editorStore.state.history.present.clips).find(
    (candidate) => candidate.id === clipId
  )
  if (!placed) return
  previewAnimation(
    animationPreviewRange(
      placed,
      clipAnimationWindows(placed, placed.endUs - placed.startUs),
      phase
    )
  )
}

const NONE = 'none'

const OPTIONS = [NONE, ...ClipAnimationKind.literals] as const

const OPTION_ICONS = {
  none: BlockIcon,
  fade: GradientIcon,
  zoomIn: ZoomInIcon,
  zoomOut: ZoomOutIcon,
  slideLeft: ArrowBackIcon,
  slideRight: ArrowForwardIcon,
  slideUp: ArrowUpwardIcon,
  slideDown: ArrowDownwardIcon,
  spin: RotateRightIcon,
} satisfies Record<(typeof OPTIONS)[number], unknown>
