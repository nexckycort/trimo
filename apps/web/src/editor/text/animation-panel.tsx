import {
  chooseTextAnimation,
  editLinkedTexts,
  MAX_TEXT_LOOP_SPEED,
  maxTextAnimationUs,
  MIN_TEXT_ANIMATION_US,
  MIN_TEXT_LOOP_SPEED,
  type Project,
  setTextAnimation,
  setTextLoop,
  type TextAnimation,
  type TextAnimationKind,
  type TextAnimationPhase,
  textAnimationWindows,
  type TextLoopKind,
  textLoopOf,
  type TextOverlay,
  US_PER_SECOND,
} from '@trimo/core'
import { useState } from 'react'
import PlayIcon from '~icons/material-symbols/play-arrow'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit, editorStore } from '../editor-store'
import {
  animationPreviewRange,
  previewAnimation,
} from '../tools/animation-preview'
import { formatSeconds } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { type AnimationTab, AnimationTiles } from './animation-tiles'
import { useLiveSelectedText } from './selected-text'

export function TextAnimationPanel() {
  const text = useLiveSelectedText()
  const [tab, setTab] = useState<AnimationTab>('in')
  if (!text) return null
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.textStyle.animation}
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.id === value)
          if (next) setTab(next.id)
        }}
        className='w-full'
      >
        {TABS.map((item) => (
          <ToggleGroupItem key={item.id} value={item.id}>
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {tab === 'loop' ? (
        <LoopControls text={text} />
      ) : (
        <PhaseControls key={tab} text={text} phase={tab} />
      )}
    </div>
  )
}

function PhaseControls({
  text,
  phase,
}: {
  text: TextOverlay
  phase: TextAnimationPhase
}) {
  const animation = phase === 'in' ? text.animIn : text.animOut
  const label =
    phase === 'in'
      ? strings.textStyle.animationIn
      : strings.textStyle.animationOut
  const patch = (project: Project, next: Partial<TextAnimation>) =>
    editLinkedTexts(project, text.id, (current, id) =>
      setTextAnimation(current, id, phase, next)
    )
  const apply = (change: (project: Project) => Project) => {
    edit(change)
    play(text.id, phase)
  }
  return (
    <div className='flex flex-col gap-3'>
      <AnimationTiles
        tab={phase}
        label={`${strings.textStyle.animation}: ${label}`}
        kinds={phase === 'in' ? IN_KINDS : outKinds(animation.kind)}
        value={animation.kind}
        font={text.font}
        labelOf={(kind) => kindLabel(phase, kind)}
        onChoose={(kind) =>
          apply((project) =>
            editLinkedTexts(project, text.id, (current, id) =>
              chooseTextAnimation(current, id, phase, kind)
            )
          )
        }
      />
      {animation.kind === 'none' ? null : (
        <AmountRow
          label={`${strings.textStyle.duration}: ${label}`}
          preview={`${strings.textStyle.preview}: ${label}`}
          onPreview={() => play(text.id, phase)}
        >
          <LiveSlider
            label={`${strings.textStyle.duration}: ${label}`}
            value={animation.durationUs / US_PER_SECOND}
            min={MIN_TEXT_ANIMATION_US / US_PER_SECOND}
            max={maxTextAnimationUs(animation.kind) / US_PER_SECOND}
            step={0.1}
            format={formatSeconds}
            change={(project, seconds) =>
              patch(project, { durationUs: seconds * US_PER_SECOND })
            }
          />
        </AmountRow>
      )}
      {animation.kind === 'typewriter' ? (
        <div className='flex flex-col gap-3'>
          <ToggleGroup
            type='single'
            aria-label={strings.textStyle.unit}
            value={animation.unit ?? 'letter'}
            onValueChange={(value) => {
              const unit = UNITS.find((option) => option === value)
              if (unit) apply((project) => patch(project, { unit }))
            }}
            className='w-full'
          >
            {UNITS.map((unit) => (
              <ToggleGroupItem key={unit} value={unit}>
                {strings.textStyle.units[unit]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className='flex items-center justify-between gap-2 text-sm'>
            <span>{strings.textStyle.cursor}</span>
            <Switch
              aria-label={strings.textStyle.cursor}
              checked={animation.cursor ?? false}
              onCheckedChange={(cursor) =>
                apply((project) => patch(project, { cursor }))
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function LoopControls({ text }: { text: TextOverlay }) {
  const loop = textLoopOf(text)
  const patch = (
    project: Project,
    next: { kind?: TextLoopKind; speed?: number }
  ) =>
    editLinkedTexts(project, text.id, (current, id) =>
      setTextLoop(current, id, next)
    )
  return (
    <div className='flex flex-col gap-3'>
      <AnimationTiles
        tab='loop'
        label={`${strings.textStyle.animation}: ${strings.textStyle.animationLoop}`}
        kinds={LOOP_KINDS}
        value={loop.kind}
        font={text.font}
        labelOf={(kind) => strings.textStyle.loopKinds[kind]}
        onChoose={(kind) => {
          edit((project) => patch(project, { kind }))
          play(text.id, 'loop')
        }}
      />
      {loop.kind === 'none' ? null : (
        <AmountRow
          label={strings.textStyle.speed}
          preview={`${strings.textStyle.preview}: ${strings.textStyle.animationLoop}`}
          onPreview={() => play(text.id, 'loop')}
        >
          <LiveSlider
            label={strings.textStyle.speed}
            value={loop.speed}
            min={MIN_TEXT_LOOP_SPEED}
            max={MAX_TEXT_LOOP_SPEED}
            step={0.25}
            format={formatSpeed}
            change={(project, speed) => patch(project, { speed })}
          />
        </AmountRow>
      )}
    </div>
  )
}

function AmountRow({
  label,
  preview,
  onPreview,
  children,
}: {
  label: string
  preview: string
  onPreview: () => void
  children: React.ReactNode
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <span aria-hidden className='text-xs font-medium text-muted-foreground'>
        {label}
      </span>
      <div className='flex items-center gap-2'>
        <div className='min-w-0 flex-1'>{children}</div>
        <Button
          variant='outline'
          size='icon'
          aria-label={preview}
          onClick={onPreview}
        >
          <PlayIcon />
        </Button>
      </div>
    </div>
  )
}

const play = (textId: string, tab: AnimationTab) => {
  const text = editorStore.state.history.present.texts.find(
    (candidate) => candidate.id === textId
  )
  if (!text) return
  const kind =
    tab === 'loop'
      ? textLoopOf(text).kind
      : tab === 'in'
        ? text.animIn.kind
        : text.animOut.kind
  if (kind === 'none') return
  previewAnimation(animationPreviewRange(text, textAnimationWindows(text), tab))
}

const formatSpeed = (speed: number) =>
  `${speed.toFixed(Number.isInteger(speed * 10) ? 1 : 2)}x`

const kindLabel = (phase: TextAnimationPhase, kind: TextAnimationKind) => {
  if (phase === 'in') return strings.textStyle.kinds[kind]
  const labels: Partial<Record<TextAnimationKind, string>> =
    strings.textStyle.outKinds
  return labels[kind] ?? strings.textStyle.kinds[kind]
}

const TABS = [
  { id: 'in', label: strings.textStyle.animationIn },
  { id: 'out', label: strings.textStyle.animationOut },
  { id: 'loop', label: strings.textStyle.animationLoop },
] as const

const IN_KINDS: readonly TextAnimationKind[] = [
  'none',
  'fade',
  'typewriter',
  'words',
  'pop',
  'zoom',
  'bounce',
  'slideUp',
  'slideDown',
  'slideLeft',
  'slideRight',
  'blur',
  'spin',
  'glow',
]

const OUT_KINDS: readonly TextAnimationKind[] = [
  'none',
  'fade',
  'zoom',
  'slideUp',
  'slideDown',
  'slideLeft',
  'slideRight',
  'blur',
  'spin',
  'typewriter',
]

const outKinds = (current: TextAnimationKind) =>
  current === 'pop' || current === 'bounce'
    ? [...OUT_KINDS, current]
    : OUT_KINDS

const LOOP_KINDS: readonly TextLoopKind[] = [
  'none',
  'pulse',
  'float',
  'blink',
  'shake',
  'bounce',
  'wave',
  'glow',
]

const UNITS = ['letter', 'word'] as const
