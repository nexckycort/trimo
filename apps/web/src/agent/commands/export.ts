import { AgentError } from '@trimo/agent'
import {
  canExportAudioOnly,
  exportFrameRates,
  exportVideoBitrate,
  preferredExportSettings,
  projectDurationUs,
  toEngineTimeline,
  type ExportCodec,
  type ExportPreference,
  type ExportSettings,
} from '@trimo/core'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { blockPlayback } from '@/editor/playback'
import { runExport } from '@/export/export-job'
import { inspectExport } from '@/export/export-report'
import {
  sourceFrameRate,
  supportedAudio,
  supportsVideo,
} from '@/export/export-settings'
import { beginExport, isExporting } from '@/export/export-status'
import { pendingCount, waitForStabilization } from '@/export/stabilization-wait'
import type { AgentCommandHandler } from '../dispatch'
import { sendOutboundFile } from '../outbound-stream'
import { exportFailure } from './export-error'
import { withHeartbeat } from './heartbeat'

const ExportParams = Schema.Struct({
  resolution: Schema.optional(Schema.Literals([480, 720, 1080, 2160])),
  fps: Schema.optional(Schema.Finite),
  codec: Schema.optional(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optional(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
  audioOnly: Schema.optional(Schema.Boolean),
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
  if (projectDurationUs(project) === 0)
    throw new AgentError('invalid', 'The project has no media to export')
  if (isExporting())
    throw new AgentError('busy', 'An export is already running')
  const finishExport = beginExport()
  try {
    const settings = await exportSettings(project, decoded.success)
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
      result = await runExport(project, settings, context.signal, (fraction) =>
        context.progress(fraction * 0.9, 'Rendering export')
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

const exportSettings = async (
  project: typeof editorStore.state.history.present,
  options: typeof ExportParams.Type
): Promise<ExportSettings> => {
  if (!(await supportedAudio()))
    throw new AgentError(
      'unsupported_export',
      'This browser cannot encode audio'
    )
  const sourceFps = await sourceFrameRate(toEngineTimeline(project)).catch(
    () => 0
  )
  const preference: ExportPreference = {
    ...(options.resolution !== undefined && { shortSide: options.resolution }),
    ...(options.fps !== undefined && { fps: options.fps }),
    ...(options.codec && { codec: options.codec }),
    ...(options.quality && { quality: options.quality }),
  }
  const preferred = preferredExportSettings(
    project,
    preference,
    exportFrameRates(project, sourceFps)
  )
  const audioOnly = options.audioOnly === true && canExportAudioOnly(project)
  const settings = { ...preferred, audioOnly }
  if (audioOnly) return settings
  const codec = await supportedCodec(settings, options.codec)
  return { ...settings, codec }
}

const supportedCodec = async (
  settings: ExportSettings,
  requested?: ExportCodec
): Promise<ExportCodec> => {
  const primary = requested ?? settings.codec
  if (await supportsSettings(settings, primary)) return primary
  const alternate = primary === 'h264' ? 'hevc' : 'h264'
  if (!requested && (await supportsSettings(settings, alternate)))
    return alternate
  throw new AgentError(
    'unsupported_export',
    `This browser cannot encode ${requested ?? 'video'} with the selected settings`
  )
}

const supportsSettings = (settings: ExportSettings, codec: ExportCodec) =>
  supportsVideo(
    codec,
    settings.resolution.width,
    settings.resolution.height,
    settings.fps,
    exportVideoBitrate({ ...settings, codec })
  )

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
