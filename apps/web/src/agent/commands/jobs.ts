import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import { editorStore, select } from '@/editor/editor-store'
import { seekPlayback } from '@/editor/playback'
import { toggleReverse } from '@/editor/timing/reverse'
import { pressContext } from '@/editor/tools/tool-store'
import { decodeParams } from '../decode-params'
import type { AgentCommandHandler } from '../dispatch'
import { checkRevision, currentRevision, openProject } from '../revision'
import { withHeartbeat } from './heartbeat'

const ReverseParams = Schema.Struct({ clipId: Schema.String })
const FreezeParams = Schema.Struct({
  atUs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  ifRevision: Schema.optional(Schema.Int),
})

export const reverse: AgentCommandHandler = async (params, context) => {
  const input = decodeParams(ReverseParams, params, 'Invalid reverse request')
  const before = openProject()
  const clip = before.clips.find((item) => item.id === input.clipId)
  if (!clip) throw new AgentError('not_found', 'The clip was not found')
  select({ scope: 'clip', id: clip.id })
  await withHeartbeat(
    toggleReverse(
      {
        ...pressContext(),
        selection: { scope: 'clip', id: clip.id },
      },
      context.signal
    ),
    () => context.progress(0, 'Still preparing the reversed clip')
  )
  const updated = editorStore.state.history.present.clips.find(
    (item) => item.id === clip.id
  )
  if (!updated || Boolean(clip.reversed) === Boolean(updated.reversed))
    throw new AgentError('job_failed', 'The clip could not be reversed')
  return { revision: currentRevision(), reversed: Boolean(updated.reversed) }
}

export const freeze: AgentCommandHandler = async (params, context) => {
  const input = decodeParams(
    FreezeParams,
    params,
    'Invalid freeze frame request'
  )
  const before = openProject()
  checkRevision(input.ifRevision)
  seekPlayback(input.atUs)
  const { freezeFrame } = await import('@/editor/timing/tools')
  if (editorStore.state.history.present.id !== before.id)
    throw new AgentError('project_changed', 'The open project changed')
  checkRevision(input.ifRevision)
  const clipId = await freezeFrame(
    { ...pressContext(), playheadUs: input.atUs },
    context.signal
  )
  context.signal.throwIfAborted()
  const after = editorStore.state.history.present
  if (after.id !== before.id)
    throw new AgentError('project_changed', 'The open project changed')
  if (!clipId)
    throw new AgentError('job_failed', 'A freeze frame could not be created')
  return { revision: currentRevision(), clipId }
}
