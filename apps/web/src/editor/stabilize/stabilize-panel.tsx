import { useSelector } from '@tanstack/react-store'
import {
  type Asset,
  setClipStabilization,
  STABILIZE_LEVEL_NAMES,
  STABILIZE_LEVELS,
  type StabilizationStatus,
  stabilizationKey,
  stabilizationStatus,
  stabilizedAsset,
  stabilizeLevelOf,
} from '@trimo/core'
import { Button } from '@/components/ui/button'
import { SteppedSlider } from '@/components/ui/stepped-slider'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { selectedClipOf } from '../tools/selected'
import { useSelectedClip, useToolState } from '../tools/tool-hooks'
import {
  analyzeStabilization,
  motionProgress,
  stabilizationStore,
} from './stabilize-store'

const STOPS = [null, ...STABILIZE_LEVEL_NAMES]

const LABELS = [
  strings.stabilize.off,
  ...STABILIZE_LEVEL_NAMES.map((level) => strings.stabilize.levels[level]),
]

export function StabilizePanel() {
  const clip = useSelectedClip()
  const asset = useToolState((state) => {
    const selected = selectedClipOf(state)
    return selected && stabilizedAsset(state.project, selected)
  })
  if (!clip) return null
  const current = STOPS.indexOf(stabilizeLevelOf(clip))
  return (
    <div className='flex flex-col gap-3'>
      <SteppedSlider
        aria-label={strings.stabilize.title}
        labels={LABELS}
        index={current}
        onIndexCommit={(index) => {
          if (index === current) return
          const level = STOPS[index]
          if (asset && level) analyzeStabilization(asset.id)
          edit((project) =>
            setClipStabilization(
              project,
              clip.id,
              level ? STABILIZE_LEVELS[level] : null
            )
          )
        }}
      />
      <StabilizeStatus asset={asset} strength={clip.stabilize?.strength} />
    </div>
  )
}

function StabilizeStatus({
  asset,
  strength,
}: {
  asset: Asset | undefined
  strength: number | undefined
}) {
  const status = useSelector(stabilizationStore, (state) =>
    stabilizationStatus(
      state,
      asset && strength
        ? { asset, strength, key: stabilizationKey(asset.id, strength) }
        : undefined
    )
  )
  const action = asset ? ACTIONS[status] : undefined
  return (
    <>
      <div className='flex items-center gap-2'>
        <p aria-live='polite' className='flex-1 text-xs text-muted-foreground'>
          {NOTES[status]}
        </p>
        {action && asset ? (
          <Button
            size='sm'
            variant='secondary'
            onClick={() => analyzeStabilization(asset.id)}
          >
            {action}
          </Button>
        ) : null}
      </div>
      {status === 'analyzing' && asset ? (
        <AnalysisProgress assetId={asset.id} />
      ) : null}
    </>
  )
}

function AnalysisProgress({ assetId }: { assetId: string }) {
  const percent = useSelector(motionProgress, (progress) =>
    Math.round((progress[assetId] ?? 0) * 100)
  )
  return (
    <div
      role='progressbar'
      aria-label={strings.stabilize.analyzing}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className='h-1 overflow-hidden rounded-full bg-muted'
    >
      <div
        className='h-full origin-left bg-primary transition-transform'
        style={{ transform: `scaleX(${percent / 100})` }}
      />
    </div>
  )
}

const NOTES: Record<StabilizationStatus, string> = {
  off: strings.stabilize.hint,
  needsAnalysis: strings.stabilize.needsAnalysis,
  analyzing: strings.stabilize.analyzing,
  ready: strings.stabilize.ready,
  unavailable: strings.stabilize.unavailable,
}

const ACTIONS: Partial<Record<StabilizationStatus, string>> = {
  needsAnalysis: strings.stabilize.analyze,
  unavailable: strings.stabilize.retry,
}
