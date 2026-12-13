import { AgentError, VisualizerParams } from '@trimo/agent'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import {
  prepareUploads,
  nextUploadStream,
  resolveMediaPath,
} from './media-tools.js'
import { color, state, time, unit } from './motion-session.js'
import type { ToolDefinition } from './registry.js'

const VisualizerInput = Schema.Struct({
  path: Schema.String,
  startUs: time,
  durationUs: time,
  sourceStartUs: Schema.optionalKey(time),
  mode: Schema.optionalKey(Schema.Literals(['spectrum', 'waveform'])),
  color: Schema.optionalKey(color),
  fps: Schema.optionalKey(Schema.Int),
  x: Schema.optionalKey(unit),
  y: Schema.optionalKey(unit),
  scale: Schema.optionalKey(Schema.Finite),
  ifRevision: Schema.optionalKey(Schema.Int),
})

export const createVisualizerTool = (
  session: ReturnType<typeof createSession>
): ToolDefinition => ({
  name: 'add_audio_visualizer',
  title: 'Add audio-reactive overlay',
  description:
    'Render a synchronized spectrum or waveform from a local audio/video file inside the Trimo editor (hardware video encoder, nothing to install) and add it as a muted chroma-key video overlay. Regenerate if source timing or mix changes.',
  input: VisualizerInput,
  annotations: { destructiveHint: true, openWorldHint: true },
  run: async (input, context) => {
    const options = Schema.decodeUnknownSync(VisualizerInput)(input)
    const current = await state(session, options.ifRevision, context)
    if (
      options.startUs + options.durationUs > current.project.durationUs ||
      (options.scale !== undefined &&
        (options.scale < 0.05 || options.scale > 4))
    )
      throw new AgentError('bad_request', 'Invalid visualizer timing or scale')
    const decoded = Schema.decodeUnknownResult(VisualizerParams)({
      startUs: options.startUs,
      durationUs: options.durationUs,
      sourceStartUs: options.sourceStartUs ?? 0,
      mode: options.mode ?? 'spectrum',
      color: options.color ?? '#ffb454',
      fps: options.fps ?? 30,
      x: options.x ?? 0.5,
      y: options.y ?? 0.78,
      scale: options.scale ?? 0.8,
      ifRevision: current.revision,
    })
    if (decoded._tag === 'Failure')
      throw new AgentError(
        'bad_request',
        'Invalid visualizer settings',
        String(decoded.failure)
      )
    const media = await resolveMediaPath(options.path)
    if (media.kind === 'image')
      throw new AgentError(
        'unsupported_media',
        'Expected an audio or video file'
      )
    const prepared = await prepareUploads([media.path], nextUploadStream)
    try {
      return await session.call(
        'jobs.visualizer',
        { options: decoded.success, uploads: prepared.descriptors },
        { ...context, uploads: prepared.transfers, idleMs: 60_000 }
      )
    } finally {
      prepared.transfers.forEach((upload) => upload.source.destroy?.())
    }
  },
})
