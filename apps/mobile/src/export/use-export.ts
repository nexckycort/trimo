import { type ExportSettings, type Project, toExportRequest } from '@trimo/core'
import { CodedError } from 'expo'
import { useEffect, useState } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import {
  EXPORT_CANCELLED,
  type ExportVideoResult,
  TrimoEngine,
} from 'trimo-engine'
import { holdBackgroundWork } from '@/lib/job-queue'

export type ExportPhase =
  | { tag: 'Idle' }
  | { tag: 'Exporting' }
  | { tag: 'Saved'; result: ExportVideoResult; media: 'video' | 'audio' }
  | { tag: 'Failed'; message: string }

export const useExport = () => {
  const [phase, setPhase] = useState<ExportPhase>({ tag: 'Idle' })
  const progress = useSharedValue(0)

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
      progress.set(event.progress)
    )
    return () => {
      subscription.remove()
      void TrimoEngine.cancelExport()
      holdBackgroundWork(false)
    }
  }, [progress])

  const start = async (project: Project, settings: ExportSettings) => {
    progress.set(0)
    setPhase({ tag: 'Exporting' })
    const request = toExportRequest(project, settings)
    holdBackgroundWork(true)
    setPhase(
      await TrimoEngine.exportVideo(
        JSON.stringify(request.timeline),
        request.options
      ).then(
        (result): ExportPhase => ({
          tag: 'Saved',
          result,
          media: settings.audioOnly ? 'audio' : 'video',
        }),
        (error: unknown): ExportPhase => failure(error)
      )
    )
    holdBackgroundWork(false)
  }

  return {
    phase,
    progress,
    start,
    cancel: () => void TrimoEngine.cancelExport(),
    reset: () => setPhase({ tag: 'Idle' }),
  }
}

const failure = (error: unknown): ExportPhase => {
  if (error instanceof CodedError && error.code === EXPORT_CANCELLED)
    return { tag: 'Idle' }
  return {
    tag: 'Failed',
    message: error instanceof Error ? error.message : String(error),
  }
}
