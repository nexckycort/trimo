import {
  type ExportRequest,
  exportKind,
  type LoudnessMeasurement,
  pendingStabilizations,
  type Project,
  projectHasAudio,
  toExportRequest,
} from '@trimo/core'
import { CodedError } from 'expo'
import { File, Paths } from 'expo-file-system'
import { useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { EXPORT_CANCELLED, TrimoEngine, VIDEO_CODEC_FAILED } from 'trimo-engine'
import { cancelMix } from '@/editor/audio/mix-store'
import { useStabilization } from '@/editor/stabilize/stabilize-store'
import { errorSummary, rootCause } from '@/lib/error-causes'
import { holdBackgroundWork } from '@/lib/job-queue'
import { reportError } from '@/lib/nexo'
import { exportDetails } from './export-details'
import {
  baseNameOf,
  containerOf,
  type ExportContainer,
  type ExportFileType,
  fcpxmlFile,
  safeFileName,
  subtitleFiles,
  type TextFile,
} from './export-files'
import type { ExportJob } from './export-job'
import { gainFor, toNativeOptions } from './native-options'
import { createProgressWindow, MEASURE_SHARE } from './progress-window'

export type OutputFile = { uri: string; type: ExportFileType }

export type SavedExport = {
  container: ExportContainer
  files: readonly OutputFile[]
  loudness: (LoudnessMeasurement & { gainDb: number }) | undefined
}

export type ExportPhase =
  | { tag: 'Waiting' }
  | { tag: 'Exporting' }
  | { tag: 'Saved'; saved: SavedExport }
  | {
      tag: 'Failed'
      message: string
      cause: string | null
      lowerResolutionMayHelp: boolean
    }

const EXPORTING: ExportPhase = { tag: 'Exporting' }
const WAITING: ExportPhase = { tag: 'Waiting' }

export const useExport = (job: ExportJob, opened: boolean) => {
  const [phase, setPhase] = useState<ExportPhase>(
    job.waitForStabilization ? WAITING : EXPORTING
  )
  const progress = useSharedValue(0)
  const window = useMemo(
    () => createProgressWindow((value) => progress.set(value)),
    [progress]
  )

  useEffect(() => {
    if (!opened) return undefined
    const subscription = TrimoEngine.addListener('onExportProgress', (event) =>
      window.report(event.progress)
    )
    const start = () => {
      setPhase(EXPORTING)
      void runExport(job, window).then(setPhase)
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
  }, [job, window, opened])

  return {
    phase,
    progress,
    retry: () => {
      window.use(0, 1)
      setPhase(EXPORTING)
      void runExport(job, window).then(setPhase)
    },
  }
}

type Window = ReturnType<typeof createProgressWindow>

const runExport = async (job: ExportJob, window: Window) => {
  await cancelMix()
  holdBackgroundWork(true)
  window.use(0, 1)
  const phase = await produce(job, window).then(
    (saved): ExportPhase => ({ tag: 'Saved', saved }),
    (error: unknown): ExportPhase => {
      if (error instanceof CodedError && error.code === EXPORT_CANCELLED)
        return EXPORTING
      void exportDetails(job, window.reached()).then((details) =>
        reportError(
          error,
          { area: 'export', format: exportKind(job.settings) },
          details
        )
      )
      return {
        tag: 'Failed',
        message: errorSummary(error),
        cause: rootCause(error),
        lowerResolutionMayHelp:
          Platform.OS === 'ios' ||
          (error instanceof CodedError && error.code === VIDEO_CODEC_FAILED),
      }
    }
  )
  holdBackgroundWork(false)
  return phase
}

const produce = async (
  job: ExportJob,
  window: Window
): Promise<SavedExport> => {
  const container = containerOf(job.settings)
  if (exportKind(job.settings) === 'fcpxml') {
    const base = safeFileName(job.project.name, 'Trimo')
    return {
      container,
      files: [await writeText(fcpxmlFile(job.project, base))],
      loudness: undefined,
    }
  }
  const request = toExportRequest(
    job.project,
    job.settings,
    useStabilization.getState().uris
  )
  const loudness = await normalize(job, request, window)
  const result = await TrimoEngine.exportVideo(
    JSON.stringify(request.timeline),
    toNativeOptions(request, loudness?.gainDb ?? 0)
  )
  const sidecars = await Promise.all(
    subtitleFiles(
      job.project,
      job.settings.subtitles,
      baseNameOf(result.fileUri)
    ).map(writeText)
  )
  return {
    container,
    files: [{ uri: result.fileUri, type: container }, ...sidecars],
    loudness,
  }
}

const normalize = async (
  job: ExportJob,
  request: ExportRequest,
  window: Window
): Promise<SavedExport['loudness']> => {
  if (!request.options.loudness || !projectHasAudio(job.project))
    return undefined
  const share = request.options.audioOnly
    ? MEASURE_SHARE.audio
    : MEASURE_SHARE.video
  window.use(0, share)
  const measured = await TrimoEngine.measureLoudness(
    JSON.stringify(request.timeline)
  )
  window.use(share, 1 - share)
  return {
    integratedLufs: measured.integratedLufs,
    truePeakDbtp: measured.truePeakDbtp,
    gainDb: gainFor(request, measured),
  }
}

const writeText = async (file: TextFile): Promise<OutputFile> => {
  const target = new File(Paths.cache, file.name)
  await target.write(file.text)
  return { uri: target.uri, type: file.type }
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
