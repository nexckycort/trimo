import { toExportRequest } from '@trimo/core'
import { CodedError } from 'expo'
import { useEffect, useState } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import {
  EXPORT_CANCELLED,
  type ExportVideoResult,
  TrimoEngine,
} from 'trimo-engine'
import { useStabilization } from '@/editor/stabilize/stabilize-store'
import { holdBackgroundWork } from '@/lib/job-queue'
import type { ExportJob } from './export-job'

export type ExportPhase =
  | { tag: 'Exporting' }
  | { tag: 'Saved'; result: ExportVideoResult; media: 'video' | 'audio' }
  | { tag: 'Failed'; message: string }

const EXPORTING: ExportPhase = { tag: 'Exporting' }

export const useExport = (job: ExportJob) => {
  const [phase, setPhase] = useState<ExportPhase>(EXPORTING)
  const progress = useSharedValue(0)

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
      progress.set(event.progress)
    )
    void runExport(job).then(setPhase)
    return () => {
      subscription.remove()
      void TrimoEngine.cancelExport()
      holdBackgroundWork(false)
    }
  }, [job, progress])

  return {
    phase,
    progress,
    retry: () => {
      progress.set(0)
      setPhase(EXPORTING)
      void runExport(job).then(setPhase)
    },
  }
}

const runExport = async (job: ExportJob) => {
  const request = toExportRequest(
    job.project,
    job.settings,
    useStabilization.getState().uris
  )
  holdBackgroundWork(true)
  const phase = await TrimoEngine.exportVideo(
    JSON.stringify(request.timeline),
    request.options
  ).then(
    (result): ExportPhase => ({
      tag: 'Saved',
      result,
      media: job.settings.audioOnly ? 'audio' : 'video',
    }),
    (error: unknown): ExportPhase =>
      error instanceof CodedError && error.code === EXPORT_CANCELLED
        ? EXPORTING
        : {
            tag: 'Failed',
            message: error instanceof Error ? error.message : String(error),
          }
  )
  holdBackgroundWork(false)
  return phase
}
