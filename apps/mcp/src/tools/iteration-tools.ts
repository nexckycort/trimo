import { iterationSchemas, type IterationTool } from '@trimo/agent'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { createOutputTools, ExportOptionFields } from './output-tools.js'
import type { ToolDefinition } from './registry.js'

const descriptions: Record<IterationTool, string> = {
  inspect_motion:
    'Inspect sampled rendered frames, motion differences and keyframe trajectories. Returns a contact sheet image. Pauses playback and restores the playhead.',
  contact_sheet:
    'Capture a grid of timestamped preview frames without exporting a video.',
  inspect_colors: 'Sample rendered frame palettes and luminance.',
  detect_black_frames:
    'Detect near-black sampled frames. Not an exhaustive scan.',
  inspect_keyframes:
    'Inspect keyframes and interpolated layer positions within a time range.',
  inspect_layout:
    'Check approximate text and overlay bounds and possible overlaps. These are warnings, not exact compositor geometry.',
  validate_project:
    'Validate source media, keyframes, empty timeline and approximate layout.',
  inspect_audio:
    'Analyze up to 120 seconds of the mixed project audio: peaks, RMS, silence, sampled frequencies and estimated onsets.',
  detect_beats:
    'Find estimated beat/onset timestamps in the mixed audio (maximum 120 seconds).',
  compare_revisions:
    'Compare two named checkpoints from save_checkpoint and list the added, removed, changed and reordered items.',
  get_feedback:
    'Read timestamped user feedback, optionally including resolved comments.',
  add_feedback:
    'Attach feedback to a timeline time, optional layer ID and normalized canvas rectangle.',
  resolve_feedback: 'Mark a feedback comment resolved or reopen it.',
}
const writes = new Set<IterationTool>(['add_feedback', 'resolve_feedback'])
const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const RangeExport = Schema.Struct({
  ...ExportOptionFields,
  outputPath: Schema.String.check(Schema.isMinLength(1)),
  startUs: time,
  endUs: time,
  resolution: Schema.optionalKey(Schema.Literals([480, 720, 1080, 2160])),
  fps: Schema.optionalKey(
    Schema.Finite.check(Schema.isBetween({ minimum: 1, maximum: 120 }))
  ),
  codec: Schema.optionalKey(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optionalKey(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
  overwrite: Schema.optionalKey(Schema.Boolean),
  audioOnly: Schema.optionalKey(Schema.Boolean),
  waitForStabilization: Schema.optionalKey(Schema.Boolean),
})
export const createIterationTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => {
  const exportTool = createOutputTools(session).find(
    (t) => t.name === 'export_video'
  )!
  const names: IterationTool[] = [
    'inspect_motion',
    'contact_sheet',
    'inspect_colors',
    'detect_black_frames',
    'inspect_keyframes',
    'inspect_layout',
    'validate_project',
    'inspect_audio',
    'detect_beats',
    'compare_revisions',
    'get_feedback',
    'add_feedback',
    'resolve_feedback',
  ]
  const tools: ToolDefinition[] = names.map((name) => ({
    name,
    title: name.replaceAll('_', ' '),
    description: descriptions[name],
    input: iterationSchemas[name],
    annotations: writes.has(name)
      ? { readOnlyHint: false }
      : { readOnlyHint: true, idempotentHint: true },
    run: (input, context) =>
      session.call(`iteration.${name}`, input, { ...context, idleMs: 60_000 }),
  }))
  for (const name of ['preview_range', 'render_range'] as const)
    tools.push({
      name,
      title: name.replaceAll('_', ' '),
      description:
        name === 'preview_range'
          ? 'Render only the selected interval as a lightweight MP4 (480p, smaller quality by default).'
          : 'Export only the specified source timeline interval, with audio and animation continuity.',
      input: RangeExport,
      annotations: { openWorldHint: true, destructiveHint: true },
      run: (input, context) => {
        const options = Schema.decodeUnknownSync(RangeExport)(input)
        return exportTool.run(
          {
            ...(name === 'preview_range' && {
              resolution: 480,
              quality: 'smaller',
              waitForStabilization: false,
            }),
            ...options,
          },
          context
        )
      },
    })
  return tools
}
