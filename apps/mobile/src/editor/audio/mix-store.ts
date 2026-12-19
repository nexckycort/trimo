import type { EngineTimeline } from '@trimo/core'
import { CodedError } from 'expo'
import type { SharedValue } from 'react-native-reanimated'
import { EXPORT_CANCELLED, TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { strings } from '@/i18n/strings'
import { holdBackgroundWork } from '@/lib/job-queue'
import { reportError } from '@/lib/nexo'
import {
  hasAudibleSource,
  MIX_LIMIT_US,
  type MixCheck,
  toMixCheck,
} from './mix-measure'

type Check =
  | { phase: 'reading'; key: string }
  | { phase: 'failed'; key: string; message: string }
  | { phase: 'ready'; key: string; mix: MixCheck }

const copy = strings.audioMix

const SILENT_MIX: MixCheck = {
  integratedLufs: null,
  loudnessRangeLu: null,
  truePeakDbtp: null,
  loudRegions: [],
}

export const useMix = create<{ check: Check | undefined }>()(() => ({
  check: undefined,
}))

const running: {
  read: Promise<void> | undefined
  stoppedBy: 'playback' | undefined
} = {
  read: undefined,
  stoppedBy: undefined,
}

export const analyzeMix = (
  key: string,
  timeline: EngineTimeline,
  progress: SharedValue<number>
) => {
  if (running.read) return
  if (timeline.durationUs > MIX_LIMIT_US)
    return useMix.setState({
      check: { phase: 'failed', key, message: copy.tooLong },
    })
  if (!hasAudibleSource(timeline))
    return useMix.setState({ check: { phase: 'ready', key, mix: SILENT_MIX } })
  progress.set(0)
  useMix.setState({ check: { phase: 'reading', key } })
  holdBackgroundWork(true)
  const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
    progress.set(event.progress)
  )
  running.read = TrimoEngine.measureLoudness(JSON.stringify(timeline))
    .then(
      (reading) =>
        useMix.setState({
          check: { phase: 'ready', key, mix: toMixCheck(reading) },
        }),
      (error: unknown) => useMix.setState({ check: failure(key, error) })
    )
    .finally(() => {
      subscription.remove()
      holdBackgroundWork(false)
      running.read = undefined
      running.stoppedBy = undefined
    })
}

export const cancelMix = async (reason?: 'playback') => {
  if (!running.read) return
  running.stoppedBy = reason
  await TrimoEngine.cancelExport()
  await running.read
}

export const clearMix = () => {
  void cancelMix().then(() => useMix.setState({ check: undefined }))
}

const failure = (key: string, error: unknown): Check | undefined => {
  if (error instanceof CodedError && error.code === EXPORT_CANCELLED)
    return running.stoppedBy === 'playback'
      ? { phase: 'failed', key, message: copy.cancelledByPlayback }
      : undefined
  reportError(error, { area: 'mix' })
  return { phase: 'failed', key, message: copy.failed }
}
