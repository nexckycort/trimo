import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import type { createFileSession } from '../headless/session.js'
import type { ToolDefinition } from './registry.js'

const Open = Schema.Struct({
  path: Schema.String.check(Schema.isMinLength(1)),
  discardChanges: Schema.optionalKey(Schema.Boolean),
})
const Save = Schema.Struct({ ifRevision: Schema.optionalKey(Schema.Int) })

export const createFileTools = (
  session: ReturnType<typeof createFileSession>
): ToolDefinition[] => [
  {
    name: 'open_project_file',
    title: 'Open local project file',
    description:
      'Open a .trimo archive or project JSON from disk for headless editing.',
    input: Open,
    annotations: { destructiveHint: true },
    run: (input) => {
      const options = Schema.decodeUnknownSync(Open)(input)
      return session.open(options.path, options.discardChanges)
    },
  },
  {
    name: 'save_project_file',
    title: 'Save local project file',
    description:
      'Save the headless project atomically to its original path. Creates a backup when saving a migrated project.',
    input: Save,
    annotations: { destructiveHint: true },
    run: async (input) => {
      if (!session.active)
        throw new AgentError('no_project', 'Call open_project_file first')
      return session.active.save(
        Schema.decodeUnknownSync(Save)(input).ifRevision
      )
    },
  },
]
