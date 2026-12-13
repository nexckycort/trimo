import {
  editLinkedTexts,
  MAX_TEXT_ANIMATION_US,
  MIN_TEXT_ANIMATION_US,
  type Project,
  setTextAnimation,
  type TextAnimation,
  type TextAnimationKind,
  type TextAnimationPhase,
  textAnimationWindows,
  type TextOverlay,
  US_PER_SECOND,
} from '@trimo/core'
import ArrowDownwardIcon from '~icons/material-symbols/arrow-downward'
import ArrowUpwardIcon from '~icons/material-symbols/arrow-upward'
import BlockIcon from '~icons/material-symbols/block'
import GradientIcon from '~icons/material-symbols/gradient'
import KeyboardIcon from '~icons/material-symbols/keyboard-outline'
import OpenInFullIcon from '~icons/material-symbols/open-in-full'
import PlayIcon from '~icons/material-symbols/play-arrow'
import BasketballIcon from '~icons/material-symbols/sports-basketball-outline'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import {
  animationPreviewRange,
  previewAnimation,
} from '../tools/animation-preview'
import { LiveSlider } from '../tools/live-slider'
import { OptionTile, OptionTiles } from './option-tiles'
import { useLiveSelectedText } from './selected-text'

export function TextAnimationPanel() {
  const text = useLiveSelectedText()
  if (!text) return null
  return (
    <div className='flex flex-col gap-5'>
      <PhaseControls
        text={text}
        phase='in'
        label={strings.textStyle.animationIn}
        animation={text.animIn}
      />
      <PhaseControls
        text={text}
        phase='out'
        label={strings.textStyle.animationOut}
        animation={text.animOut}
      />
    </div>
  )
}

function PhaseControls({
  text,
  phase,
  label,
  animation,
}: {
  text: TextOverlay
  phase: TextAnimationPhase
  label: string
  animation: TextAnimation
}) {
  const animate = (project: Project, patch: Partial<TextAnimation>) =>
    editLinkedTexts(project, text.id, (next, id) =>
      setTextAnimation(next, id, phase, patch)
    )
  return (
    <section className='flex flex-col gap-2'>
      <h3 className='text-xs font-medium text-muted-foreground'>{label}</h3>
      <OptionTiles
        label={`${strings.textStyle.animation}: ${label}`}
        value={animation.kind}
        onValueChange={(value) => {
          const kind = KINDS.find((option) => option.kind === value)?.kind
          if (kind) edit((project) => animate(project, { kind }))
        }}
        className='grid-cols-4'
      >
        {KINDS.map((option) => (
          <OptionTile
            key={option.kind}
            value={option.kind}
            label={strings.textStyle.kinds[option.kind]}
          >
            <span className='flex h-10 w-full items-center justify-center rounded-md bg-muted [&_svg]:size-5'>
              <option.icon aria-hidden />
            </span>
          </OptionTile>
        ))}
      </OptionTiles>
      {animation.kind === 'none' ? null : (
        <div className='flex items-center gap-2'>
          <div className='min-w-0 flex-1'>
            <LiveSlider
              label={`${strings.textStyle.duration}: ${label}`}
              value={animation.durationUs / US_PER_SECOND}
              min={MIN_TEXT_ANIMATION_US / US_PER_SECOND}
              max={MAX_TEXT_ANIMATION_US / US_PER_SECOND}
              step={0.1}
              format={formatSeconds}
              change={(project, seconds) =>
                animate(project, { durationUs: seconds * US_PER_SECOND })
              }
            />
          </div>
          <Button
            variant='outline'
            size='icon'
            aria-label={`${strings.textStyle.preview}: ${label}`}
            onClick={() =>
              previewAnimation(
                animationPreviewRange(text, textAnimationWindows(text), phase)
              )
            }
          >
            <PlayIcon />
          </Button>
        </div>
      )}
    </section>
  )
}

const formatSeconds = (seconds: number) => `${seconds.toFixed(1)} s`

const KINDS = [
  { kind: 'none', icon: BlockIcon },
  { kind: 'fade', icon: GradientIcon },
  { kind: 'slideUp', icon: ArrowUpwardIcon },
  { kind: 'slideDown', icon: ArrowDownwardIcon },
  { kind: 'pop', icon: OpenInFullIcon },
  { kind: 'typewriter', icon: KeyboardIcon },
  { kind: 'bounce', icon: BasketballIcon },
] as const satisfies readonly { kind: TextAnimationKind; icon: unknown }[]
