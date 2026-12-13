import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { nextUploadStream, prepareMediaRequest } from './media-tools.js'
import type { ToolContext } from './registry.js'

export const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const unit = Schema.Finite.check(
  Schema.isBetween({ minimum: 0, maximum: 1 })
)
export const color = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i))
const State = Schema.Struct({
  revision: Schema.Int,
  project: Schema.NullOr(
    Schema.Struct({
      durationUs: time,
      canvas: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
    })
  ),
})

export const apply = async (
  session: ReturnType<typeof createSession>,
  ops: unknown[],
  revision: number,
  context: ToolContext
) => {
  const prepared = await prepareMediaRequest(
    { ops, ifRevision: revision, wait: 'media' },
    nextUploadStream
  )
  try {
    return await session.call('edit.apply', prepared.params, {
      ...context,
      uploads: prepared.uploads,
      idleMs: 60_000,
    })
  } finally {
    prepared.uploads.forEach((upload) => upload.source.destroy?.())
  }
}
export const state = async (
  session: ReturnType<typeof createSession>,
  revision: number | undefined,
  context: ToolContext
) => {
  const current = Schema.decodeUnknownSync(State)(
    await session.call('state.get', { detail: 'summary' }, context)
  )
  if (!current.project)
    throw new AgentError('no_project', 'Open a project first')
  if (revision !== undefined && current.revision !== revision)
    throw new AgentError('stale_state', 'The project revision changed')
  return { ...current, project: current.project }
}
