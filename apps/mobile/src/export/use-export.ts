import {
  pendingStabilizations,
  type Project,
  toExportRequest,
} from '@trimo/core'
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
  | { tag: 'Waiting' }
  | { tag: 'Exporting' }
  | { tag: 'Saved'; result: ExportVideoResult; media: 'video' | 'audio' }
  | { tag: 'Failed'; message: string }

const EXPORTING: ExportPhase = { tag: 'Exporting' }
const WAITING: ExportPhase = { tag: 'Waiting' }

export const useExport = (job: ExportJob) => {
  const [phase, setPhase] = useState<ExportPhase>(
    job.waitForStabilization ? WAITING : EXPORTING
  )
  const progress = useSharedValue(0)

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
      progress.set(event.progress)
    )
    const start = () => {
      setPhase(EXPORTING)
      void runExport(job).then(setPhase)
    }
    const stopWaiting = job.waitForStabilization
      ? whenStabilized(job.project, start)
      : (start(), undefined)
    return () => {
      stopWaiting?.()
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

const whenStabilized = (project: Project, run: () => void) => {
  if (
    pendingStabilizations(project, useStabilization.getState()).length === 0
  ) {
    run()
    return undefined
  }
  const unsubscribe = useStabilization.subscribe((state) => {
    if (pendingStabilizations(project, state).length > 0) return
    unsubscribe()
    run()
  })
  return unsubscribe
}
