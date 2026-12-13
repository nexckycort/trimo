import { AgentError, iterationSchemas } from '@trimo/agent'
import { projectEndUs, type Project } from '@trimo/core'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { mediaStore } from '@/media/media-store'
import { loadCheckpoint } from '@/projects/project-checkpoints'
import type { AgentCommandHandler } from '../dispatch'
import { currentRevision } from '../revision'
import { inspectAudio } from './audio'
import { keyframes, layoutDiagnostics, validate } from './diagnostics'
import { sampleFrames } from './frames'
import type { TimeRange } from './math'
import { diffProjects } from './project-diff'
import { addFeedback, readReview, setFeedbackResolved } from './review-store'

const projectNow = () => {
  const p = editorStore.state.history.present
  if (!p.id) throw new AgentError('no_project', 'Open a project first')
  return p
}
const rangeOf = (project: Project, input: Partial<TimeRange>) => {
  const duration = projectEndUs(project),
    startUs = input.startUs ?? 0,
    endUs = input.endUs ?? duration
  if (startUs < 0 || endUs <= startUs || endUs > duration)
    throw new AgentError(
      'bad_request',
      'Expected 0 <= startUs < endUs <= project duration'
    )
  return { startUs, endUs }
}
const checkpointNamed = async (project: Project, name: string) => {
  const checkpoint = await loadCheckpoint(project.id, name)
  if (!checkpoint)
    throw new AgentError('not_found', `Checkpoint ${name} not found`)
  return checkpoint
}
function handler<A>(
  schema: Schema.ConstraintDecoder<A>,
  run: (
    input: A,
    context: Parameters<AgentCommandHandler>[1],
    project: Project
  ) => unknown
): AgentCommandHandler {
  return (params, context) => {
    const decoded = Schema.decodeUnknownResult(schema)(params)
    if (decoded._tag === 'Failure')
      throw new AgentError(
        'bad_request',
        'Invalid iteration request',
        String(decoded.failure)
      )
    return run(decoded.success, context, projectNow())
  }
}
export const iterationHandlers = {
  'iteration.inspect_motion': handler(
    iterationSchemas.inspect_motion,
    async (input, ctx, p) => ({
      ...(await sampleFrames({ ...input, ...rangeOf(p, input) }, ctx)),
      trajectories: keyframes(p, rangeOf(p, input)),
    })
  ),
  'iteration.contact_sheet': handler(
    iterationSchemas.contact_sheet,
    (input, ctx, p) => sampleFrames({ ...input, ...rangeOf(p, input) }, ctx)
  ),
  'iteration.inspect_colors': handler(
    iterationSchemas.inspect_colors,
    (input, ctx, p) =>
      sampleFrames({ ...input, ...rangeOf(p, input) }, ctx, false)
  ),
  'iteration.detect_black_frames': handler(
    iterationSchemas.detect_black_frames,
    async (input, ctx, p) => {
      const result = await sampleFrames(
        { ...input, ...rangeOf(p, input) },
        ctx,
        false
      )
      return {
        ...result,
        blackFrames: result.samples
          .filter((f) => f.darkFraction >= 0.98)
          .map((f) => f.timeUs),
        note: 'Sampled frames only; intentional black frames may be flagged.',
      }
    }
  ),
  'iteration.inspect_keyframes': handler(
    iterationSchemas.inspect_keyframes,
    (input, _ctx, p) => ({
      layers: keyframes(p, rangeOf(p, input), input.layerId),
    })
  ),
  'iteration.inspect_layout': handler(
    iterationSchemas.inspect_layout,
    (input, _ctx, p) => layoutDiagnostics(p, rangeOf(p, input))
  ),
  'iteration.validate_project': handler(
    iterationSchemas.validate_project,
    (_input, _ctx, p) => validate(p, mediaStore.state.missing)
  ),
  'iteration.inspect_audio': handler(
    iterationSchemas.inspect_audio,
    (input, ctx, p) => inspectAudio(p, rangeOf(p, input), ctx)
  ),
  'iteration.detect_beats': handler(
    iterationSchemas.detect_beats,
    async (input, ctx, p) => {
      const audio = await inspectAudio(p, rangeOf(p, input), ctx)
      return { beatsUs: audio.beatsUs, range: audio.range, estimated: true }
    }
  ),
  'iteration.compare_revisions': handler(
    iterationSchemas.compare_revisions,
    async (input, _ctx, p) => {
      const [before, after] = await Promise.all([
        checkpointNamed(p, input.before),
        checkpointNamed(p, input.after),
      ])
      return {
        before: { name: before.name, revision: before.revision },
        after: { name: after.name, revision: after.revision },
        diff: diffProjects(before.project, after.project),
      }
    }
  ),
  'iteration.get_feedback': handler(
    iterationSchemas.get_feedback,
    async (input, _ctx, p) => ({
      feedback: (await readReview(p.id)).feedback.filter(
        (f) => input.includeResolved || !f.resolved
      ),
    })
  ),
  'iteration.add_feedback': handler(
    iterationSchemas.add_feedback,
    async (input, _ctx, p) => {
      if (input.timeUs > projectEndUs(p))
        throw new AgentError(
          'bad_request',
          'Feedback timestamp is outside project'
        )
      if (
        input.layerId &&
        ![
          ...p.clips,
          ...p.texts,
          ...p.overlays,
          ...p.audioClips,
          ...(p.filters ?? []),
        ].some((l) => l.id === input.layerId)
      )
        throw new AgentError('not_found', 'Feedback layer not found')
      return { feedback: await addFeedback(p, currentRevision(), input) }
    }
  ),
  'iteration.resolve_feedback': handler(
    iterationSchemas.resolve_feedback,
    async (input, _ctx, p) => ({
      feedback: await setFeedbackResolved(p.id, input.id, input.resolved),
    })
  ),
}
