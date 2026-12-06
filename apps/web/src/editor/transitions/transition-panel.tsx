import {
  DEFAULT_TRANSITION_US,
  MIN_TRANSITION_US,
  maxTransitionUs,
  setTransition,
  setTransitionForAll,
  TRANSITION_KINDS,
  type TransitionKind,
  US_PER_SECOND,
} from '@trimo/core'
import BlockIcon from '~icons/material-symbols/block'
import { Button } from '@/components/ui/button'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { formatSeconds } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveToolState } from '../tools/tool-hooks'
import type { ToolState } from '../tools/types'
import { TransitionPreview } from './transition-preview'

export function TransitionPanel() {
  const clip = useLiveToolState(selectedCut)
  const maxUs = useLiveToolState(cutMaxUs)
  if (!clip) return null
  if (maxUs < MIN_TRANSITION_US)
    return (
      <p className='text-sm text-muted-foreground'>
        {strings.transitions.tooShort}
      </p>
    )
  const transition = clip.transition ?? null
  const maxSeconds = Math.floor((maxUs / US_PER_SECOND) * 10) / 10
  const seconds = Math.min(
    (transition?.durationUs ?? DEFAULT_TRANSITION_US) / US_PER_SECOND,
    maxSeconds
  )
  const choose = (kind: TransitionKind | null) =>
    edit((project) =>
      setTransition(
        project,
        clip.id,
        kind && {
          kind,
          durationUs: transition?.durationUs ?? DEFAULT_TRANSITION_US,
        }
      )
    )
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.transitions.kinds}
        value={transition?.kind ?? NONE}
        onValueChange={(value) =>
          choose(TRANSITION_KINDS.find((kind) => kind === value) ?? null)
        }
      >
        <OptionTile value={NONE} label={strings.transitions.none}>
          <BlockIcon className='text-muted-foreground' />
        </OptionTile>
        {TRANSITION_KINDS.map((kind) => (
          <OptionTile
            key={kind}
            value={kind}
            label={strings.transitions.names[kind]}
          >
            <TransitionPreview kind={kind} />
          </OptionTile>
        ))}
      </OptionGrid>
      <div className='flex flex-col gap-1.5'>
        <span className='text-xs font-medium text-muted-foreground'>
          {strings.transitions.duration}
        </span>
        <LiveSlider
          label={strings.transitions.duration}
          value={seconds}
          min={MIN_TRANSITION_US / US_PER_SECOND}
          max={maxSeconds}
          step={0.1}
          disabled={!transition}
          format={formatSeconds}
          change={(project, next) =>
            transition
              ? setTransition(project, clip.id, {
                  kind: transition.kind,
                  durationUs: Math.round(next * US_PER_SECOND),
                })
              : project
          }
        />
      </div>
      <Button
        variant='outline'
        size='sm'
        className='self-start'
        onClick={() =>
          edit((project) => setTransitionForAll(project, transition))
        }
      >
        {strings.transitions.applyToAll}
      </Button>
    </div>
  )
}

const NONE = 'none'

const cutIndex = (state: ToolState) =>
  state.selection?.scope === 'transition'
    ? state.project.clips.findIndex((clip) => clip.id === state.selection?.id)
    : -1

const selectedCut = (state: ToolState) => state.project.clips[cutIndex(state)]

const cutMaxUs = (state: ToolState) => {
  const index = cutIndex(state)
  const clip = state.project.clips[index]
  return clip ? maxTransitionUs(clip, state.project.clips[index + 1]) : 0
}
