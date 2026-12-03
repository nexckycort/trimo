import { type ExportSettings, type Project, toExportRequest } from '@trimo/core'
import { CodedError } from 'expo'
import { useEffect, useState } from 'react'
import {
  EXPORT_CANCELLED,
  type ExportVideoResult,
  TrimoEngine,
} from 'trimo-engine'

export type ExportPhase =
  | { tag: 'Idle' }
  | { tag: 'Exporting'; progress: number }
  | { tag: 'Saved'; result: ExportVideoResult; media: 'video' | 'audio' }
  | { tag: 'Failed'; message: string }

export const useExport = () => {
  const [phase, setPhase] = useState<ExportPhase>({ tag: 'Idle' })

  useEffect(() => {
    const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
      setPhase((current) =>
        current.tag === 'Exporting'
          ? { tag: 'Exporting', progress: event.progress }
          : current
      )
    )
    return () => {
      subscription.remove()
      void TrimoEngine.cancelExport()
    }
  }, [])

  const start = async (project: Project, settings: ExportSettings) => {
    setPhase({ tag: 'Exporting', progress: 0 })
    const request = toExportRequest(project, settings)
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
  }

  return {
    phase,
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
