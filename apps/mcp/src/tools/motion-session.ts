import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { applyMediaEdit } from './edit-tools.js'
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

export const apply = (
  session: ReturnType<typeof createSession>,
  ops: unknown[],
  revision: number,
  context: ToolContext
) =>
  applyMediaEdit(
    session,
    { ops, ifRevision: revision, wait: 'media' },
    { ...context, idleMs: 60_000 }
  )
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
