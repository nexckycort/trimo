import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

const Named = Schema.Struct({
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  ifRevision: Schema.optionalKey(Schema.Int),
})

export const createCheckpointTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => [
  {
    name: 'save_checkpoint',
    title: 'Save checkpoint',
    description: 'Save a named snapshot of the current project.',
    input: Named,
    run: (input, context) => session.call('checkpoints.save', input, context),
  },
  {
    name: 'list_checkpoints',
    title: 'List checkpoints',
    description: 'Read the named snapshots of the current project.',
    input: Schema.Struct({}),
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: (input, context) => session.call('checkpoints.list', input, context),
  },
  {
    name: 'restore_checkpoint',
    title: 'Restore checkpoint',
    description:
      'Restore a named snapshot of the current project in one undo step.',
    input: Named,
    annotations: { destructiveHint: true },
    run: (input, context) =>
      session.call('checkpoints.restore', input, context),
  },
  {
    name: 'delete_checkpoint',
    title: 'Delete checkpoint',
    description:
      'Delete a named snapshot to free its name and one of the 20 slots.',
    input: Schema.Struct({ name: Named.fields.name }),
    annotations: { destructiveHint: true },
    run: (input, context) => session.call('checkpoints.delete', input, context),
  },
]
