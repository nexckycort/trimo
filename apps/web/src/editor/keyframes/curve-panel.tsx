import {
  addKeyframe,
  EASINGS,
  type Easing,
  easeProgress,
  removeKeyframe,
  setKeyframeEasing,
} from '@trimo/core'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useAtPlayhead } from '../tools/use-at-playhead'
import { playheadUs } from '../transport'
import { KeyframeMark } from './keyframe-mark'
import { keyframeStatus, keyframeTimeNear } from './subject'
import { useKeyframeSubject } from './use-keyframe-subject'

export function CurvePanel() {
  const subject = useKeyframeSubject()
  const item = subject?.item ?? null
  const keyUs = useAtPlayhead((timeUs) => keyframeTimeNear(item, timeUs))
  const status = useAtPlayhead((timeUs) => keyframeStatus(item, timeUs))
  if (!subject) return null
  const keyframe =
    keyUs === null
      ? undefined
      : subject.item.keyframes.find(
          (candidate) => subject.item.startUs + candidate.offsetUs === keyUs
        )
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.keyframes.curve}
        value={keyframe?.easing ?? ''}
        disabled={!keyframe}
        onValueChange={(value) => {
          const easing = EASINGS.find((candidate) => candidate === value)
          if (easing && keyUs !== null)
            edit((project) =>
              setKeyframeEasing(project, subject.target, keyUs, easing)
            )
        }}
      >
        {EASINGS.map((easing) => (
          <OptionTile
            key={easing}
            value={easing}
            label={strings.keyframes.curves[easing]}
          >
            <svg viewBox='0 0 24 24' aria-hidden className='text-foreground'>
              <path
                d={CURVES[easing]}
                fill='none'
                stroke='currentColor'
                strokeWidth={2}
                strokeLinecap='round'
                strokeLinejoin='round'
              />
            </svg>
          </OptionTile>
        ))}
      </OptionGrid>
      {keyframe ? null : (
        <p className='text-center text-xs text-muted-foreground'>
          {strings.keyframes.curveHint}
        </p>
      )}
      <Button
        variant='outline'
        size='sm'
        className='self-start'
        disabled={status === 'unavailable'}
        aria-keyshortcuts='P'
        onClick={() => {
          const timeUs = playheadUs()
          edit((project) =>
            status === 'remove'
              ? removeKeyframe(project, subject.target, timeUs)
              : addKeyframe(project, subject.target, timeUs)
          )
        }}
      >
        <KeyframeMark status={status} />
        {status === 'remove' ? strings.keyframes.remove : strings.keyframes.add}
      </Button>
    </div>
  )
}

const CURVE_SIZE = 24
const CURVE_INSET = 3
const CURVE_STEPS = 16

const curvePath = (easing: Easing) => {
  const span = CURVE_SIZE - CURVE_INSET * 2
  const point = (t: number, progress: number) =>
    `${CURVE_INSET + t * span} ${CURVE_INSET + (1 - progress) * span}`
  if (easing === 'hold') return `M${point(0, 0)}L${point(1, 0)}L${point(1, 1)}`
  return Array.from({ length: CURVE_STEPS + 1 }, (_, step) => {
    const t = step / CURVE_STEPS
    return `${step === 0 ? 'M' : 'L'}${point(t, easeProgress(easing, t))}`
  }).join('')
}

const CURVES = {
  hold: curvePath('hold'),
  linear: curvePath('linear'),
  easeIn: curvePath('easeIn'),
  easeOut: curvePath('easeOut'),
  easeInOut: curvePath('easeInOut'),
} satisfies Record<Easing, string>
