import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import { editorStore, select } from '@/editor/editor-store'
import { seekPlayback } from '@/editor/playback'
import { toggleReverse } from '@/editor/timing/reverse'
import { pressContext } from '@/editor/tools/tool-store'
import type { AgentCommandHandler } from '../dispatch'
import { checkRevision, currentRevision } from '../revision'
import { withHeartbeat } from './heartbeat'
import { addedClipId, reverseChanged } from './jobs-model'

const ReverseParams = Schema.Struct({ clipId: Schema.String })
const FreezeParams = Schema.Struct({
  atUs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  ifRevision: Schema.optional(Schema.Int),
})

export const reverse: AgentCommandHandler = async (params, context) => {
  const decoded = Schema.decodeUnknownResult(ReverseParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid reverse request',
      String(decoded.failure)
    )
  const before = editorStore.state.history.present
  const clip = before.clips.find((item) => item.id === decoded.success.clipId)
  if (!before.id) throw new AgentError('no_project', 'Open a project first')
  if (!clip) throw new AgentError('not_found', 'The clip was not found')
  select({ scope: 'clip', id: clip.id })
  await withHeartbeat(
    toggleReverse({
      ...pressContext(),
      selection: { scope: 'clip', id: clip.id },
    }),
    () => context.progress(0, 'Still preparing the reversed clip')
  )
  const updated = editorStore.state.history.present.clips.find(
    (item) => item.id === clip.id
  )
  if (
    !updated ||
    !reverseChanged(Boolean(clip.reversed), Boolean(updated.reversed))
  )
    throw new AgentError('job_failed', 'The clip could not be reversed')
  return { revision: currentRevision(), reversed: Boolean(updated.reversed) }
}

export const freeze: AgentCommandHandler = async (params) => {
  const decoded = Schema.decodeUnknownResult(FreezeParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid freeze frame request',
      String(decoded.failure)
    )
  const before = editorStore.state.history.present
  if (!before.id) throw new AgentError('no_project', 'Open a project first')
  checkRevision(decoded.success.ifRevision)
  seekPlayback(decoded.success.atUs)
  const { timingTools } = await import('@/editor/timing/tools')
  const tool = timingTools.find((entry) => entry.id === 'clip.freeze')
  if (!tool || !('onPress' in tool))
    throw new AgentError('job_failed', 'The freeze frame tool is unavailable')
  await tool.onPress({ ...pressContext(), playheadUs: decoded.success.atUs })
  const after = editorStore.state.history.present
  const clipId = addedClipId(before.clips, after.clips)
  if (!clipId)
    throw new AgentError('job_failed', 'A freeze frame could not be created')
  return { revision: currentRevision(), clipId }
}
