import { AgentError, AgentExportSettings } from '@trimo/agent'
import {
  canExportAudioOnly,
  projectDurationUs,
  toEngineTimeline,
} from '@trimo/core'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { blockPlayback } from '@/editor/playback'
import { runExport } from '@/export/export-job'
import { inspectExport } from '@/export/export-report'
import { beginExport, isExporting } from '@/export/export-status'
import { resolveExportSettings } from '@/export/resolve-export-settings'
import { pendingCount, waitForStabilization } from '@/export/stabilization-wait'
import type { AgentCommandHandler } from '../dispatch'
import { sendOutboundFile } from '../outbound-stream'
import { exportFailure } from './export-error'
import { withHeartbeat } from './heartbeat'

const ExportParams = Schema.Struct({
  ...AgentExportSettings.fields,
  startUs: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  endUs: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))),
  waitForStabilization: Schema.optional(Schema.Boolean),
})

export const exportProject: AgentCommandHandler = async (params, context) => {
  const decoded = Schema.decodeUnknownResult(ExportParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid export request',
      String(decoded.failure)
    )
  const project = editorStore.state.history.present
  if (!project.id)
    throw new AgentError('no_project', 'Open a project before exporting')
  if (
    projectDurationUs(project) === 0 &&
    !(decoded.success.audioOnly && canExportAudioOnly(project))
  )
    throw new AgentError('invalid', 'The project has no media to export')
  const range = exportRange(project, decoded.success)
  if (isExporting())
    throw new AgentError('busy', 'An export is already running')
  const finishExport = beginExport()
  try {
    const settings = await resolveExportSettings(project, decoded.success)
    if (
      decoded.success.waitForStabilization !== false &&
      pendingCount(project) > 0
    )
      await withHeartbeat(waitUntilStabilized(project, context.signal), () =>
        context.progress(0, 'Waiting for clip stabilization before export')
      )
    blockPlayback(true)
    let result: Awaited<ReturnType<typeof runExport>>
    try {
      result = await runExport(
        project,
        settings,
        context.signal,
        (fraction) => context.progress(fraction * 0.9, 'Rendering export'),
        range ? { range } : {}
      ).catch((error: unknown) => {
        throw exportFailure(error)
      })
    } finally {
      blockPlayback(false)
    }
    try {
      const report = await inspectExport(result.file)
      context.signal.throwIfAborted()
      await sendOutboundFile(
        context.requestId,
        result.file,
        result.name,
        result.file.type ||
          (result.name.endsWith('.m4a') ? 'audio/mp4' : 'video/mp4'),
        context.signal,
        (fraction) => context.progress(0.9 + fraction * 0.1, 'Sending export')
      )
      return {
        name: result.name,
        bytes: report.sizeBytes,
        container: report.container,
        report,
        ...(range && { range }),
        settings: {
          width: settings.resolution.width,
          height: settings.resolution.height,
          fps: settings.fps,
          codec: settings.codec,
          quality: settings.quality,
          audioOnly: settings.audioOnly,
        },
      }
    } finally {
      await result.release()
    }
  } finally {
    finishExport()
  }
}

const exportRange = (
  project: typeof editorStore.state.history.present,
  options: typeof ExportParams.Type
) => {
  if (options.startUs === undefined && options.endUs === undefined)
    return undefined
  const durationUs = toEngineTimeline(project).durationUs
  const range = {
    startUs: options.startUs ?? 0,
    endUs: options.endUs ?? durationUs,
  }
  if (range.endUs <= range.startUs || range.endUs > durationUs)
    throw new AgentError('bad_request', 'Invalid export range')
  return range
}

const waitUntilStabilized = (
  project: typeof editorStore.state.history.present,
  signal: AbortSignal
) =>
  new Promise<void>((resolve, reject) => {
    let cancel: (() => void) | undefined
    const cleanup = () => {
      signal.removeEventListener('abort', abort)
      cancel?.()
    }
    const abort = () => {
      cleanup()
      reject(new AgentError('cancelled', 'The export was cancelled'))
    }
    cancel = waitForStabilization(project, () => {
      cleanup()
      resolve()
    })
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
  })
