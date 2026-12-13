import { AgentError, VisualizerParams } from '@trimo/agent'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { removeFile } from '@/storage/opfs'
import type { AgentCommandHandler } from '../dispatch'
import { commitWithMedia } from './apply'
import { withHeartbeat } from './heartbeat'
import { receiveSource, UploadDescriptor } from './media'

const Params = Schema.Struct({
  options: VisualizerParams,
  uploads: Schema.Array(UploadDescriptor).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(1)
  ),
})

export const addVisualizer: AgentCommandHandler = async (params, context) => {
  const decoded = Schema.decodeUnknownResult(Params)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid audio visualizer request',
      String(decoded.failure)
    )
  const { options, uploads } = decoded.success
  const before = editorStore.state.history.present
  if (!before.id)
    throw new AgentError('no_project', 'Open a project before editing')
  const [{ createAudioVisualizer, visualizerKey }, source] = await Promise.all([
    import('@trimo/web-engine'),
    receiveSource(uploads[0]!, context.signal),
  ])
  let created: Awaited<ReturnType<typeof createAudioVisualizer>> | undefined
  try {
    created = await withHeartbeat(
      createAudioVisualizer({
        assetId: source.id,
        inUs: options.sourceStartUs,
        outUs: options.sourceStartUs + options.durationUs,
        source: source.file,
        style: { mode: options.mode, color: options.color, fps: options.fps },
        signal: context.signal,
        onProgress: (progress) =>
          context.progress(progress, 'Rendering the audio visualizer'),
      }),
      () => context.progress(0, 'Still rendering the audio visualizer')
    ).catch((error: unknown) => {
      if (context.signal.aborted)
        throw new AgentError('cancelled', 'The visualizer was cancelled')
      throw new AgentError(
        'job_failed',
        'Audio visualizer generation failed',
        error instanceof Error ? error.message : undefined
      )
    })
    if (editorStore.state.history.present.id !== before.id)
      throw new AgentError(
        'project_changed',
        'The open project changed while rendering'
      )
    return await commitWithMedia(
      editorStore.state.history.present,
      {
        ops: [
          {
            op: 'add_overlay',
            media: { upload: 0 },
            startUs: options.startUs,
            inUs: 0,
            outUs: options.durationUs,
            volume: 0,
            transform: {
              x: options.x,
              y: options.y,
              scale: options.scale,
              opacity: 1,
            },
            chroma: {
              color: visualizerKey(options.color),
              similarity: 0.18,
              smoothness: 0.08,
              spill: 0.1,
            },
          },
        ],
        ...(options.ifRevision !== undefined && {
          ifRevision: options.ifRevision,
        }),
        wait: 'media',
      },
      [created],
      context
    )
  } finally {
    await source.remove()
    const kept = created
      ? editorStore.state.history.present.assets[created.id]?.uri ===
        created.uri
      : true
    if (created && !kept) await removeFile(created.uri)
  }
}
