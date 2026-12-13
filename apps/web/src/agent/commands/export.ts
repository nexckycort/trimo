import { AgentError, AgentExportOptions } from '@trimo/agent'
import {
  canExportAudioOnly,
  exportKind,
  gifSize,
  projectDurationUs,
  subtitleCues,
  toEngineTimeline,
} from '@trimo/core'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { blockPlayback } from '@/editor/playback'
import { runExport } from '@/export/export-job'
import { beginExport, isExporting } from '@/export/export-status'
import { resolveExportSettings } from '@/export/resolve-export-settings'
import { pendingCount, waitForStabilization } from '@/export/stabilization-wait'
import type { AgentCommandHandler } from '../dispatch'
import { sendOutboundFile } from '../outbound-stream'
import { exportFailure } from './export-error'
import { withHeartbeat } from './heartbeat'

const ExportParams = Schema.Struct({
  ...AgentExportOptions.fields,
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
    !(
      (decoded.success.audioOnly || decoded.success.format === 'audio') &&
      canExportAudioOnly(project)
    )
  )
    throw new AgentError('invalid', 'The project has no media to export')
  const range = exportRange(project, decoded.success)
  if (isExporting())
    throw new AgentError('busy', 'An export is already running')
  const finishExport = beginExport()
  try {
    const settings = await resolveExportSettings(project, decoded.success)
    const kind = exportKind(settings)
    if (kind === 'fcpxml' && range)
      throw new AgentError(
        'bad_request',
        'A Final Cut Pro XML export always covers the whole timeline'
      )
    if (
      settings.subtitles.length > 0 &&
      subtitleCues(project, range).length === 0
    )
      throw new AgentError(
        'invalid',
        'The project has no captions to export as subtitles'
      )
    if (
      decoded.success.waitForStabilization !== false &&
      kind !== 'audio' &&
      kind !== 'fcpxml' &&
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
        (fraction) => context.progress(fraction * 0.8, 'Rendering export'),
        range ? { range } : {}
      ).catch((error: unknown) => {
        throw exportFailure(error)
      })
    } finally {
      blockPlayback(false)
    }
    try {
      const { inspectOutput } = await import('@/export/inspect-output')
      context.progress(0.8, 'Measuring export')
      const output = await withHeartbeat(
        inspectOutput(
          result,
          project,
          settings,
          range ? range.endUs - range.startUs : projectDurationUs(project),
          context.signal
        ),
        () => context.progress(0.8, 'Measuring export')
      )
      context.signal.throwIfAborted()
      await sendOutboundFile(
        context.requestId,
        result.file,
        result.name,
        result.mime,
        context.signal,
        (fraction) => context.progress(0.9 + fraction * 0.1, 'Sending export')
      )
      const gif = gifSize(project.canvas, settings.gif.width)
      return {
        name: result.name,
        bytes: result.file.size,
        container: result.container,
        durationUs: output.durationUs,
        width: output.width,
        height: output.height,
        ...(output.report && { report: output.report }),
        loudness:
          output.integratedLufs === null && output.truePeakDbtp === null
            ? null
            : {
                integratedLufs: output.integratedLufs,
                truePeakDbtp: output.truePeakDbtp,
                ...(result.loudness && {
                  gainDb: result.loudness.gainDb,
                  before: result.loudness.before,
                }),
              },
        maxSize:
          settings.sizeLimitBytes === null || kind !== 'video'
            ? null
            : {
                bytes: settings.sizeLimitBytes,
                met: result.file.size <= settings.sizeLimitBytes,
              },
        ...(range && { range }),
        settings: {
          width: kind === 'gif' ? gif.width : settings.resolution.width,
          height: kind === 'gif' ? gif.height : settings.resolution.height,
          fps: kind === 'gif' ? settings.gif.fps : settings.fps,
          codec: settings.codec,
          quality: settings.quality,
          audioOnly: settings.audioOnly,
          format: kind,
          audioContainer: settings.audioContainer,
          loudness: settings.loudness,
        },
        sidecars: await Promise.all(
          result.sidecars.map(async (sidecar) => ({
            name: sidecar.name,
            mime: sidecar.mime,
            text: await sidecar.file.text(),
          }))
        ),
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
