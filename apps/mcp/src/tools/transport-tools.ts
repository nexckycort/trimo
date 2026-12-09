import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

const SeekInput = Schema.Struct({
  timeUs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})
const HistoryInput = Schema.Struct({
  steps: Schema.optionalKey(
    Schema.Int.check(
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(100)
    )
  ),
})

export const createTransportTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => [
  {
    name: 'seek',
    title: 'Seek',
    description: 'Move the playhead to a time in integer microseconds.',
    input: SeekInput,
    run: (input, context) =>
      session.call('transport.set', withAction('seek', input), context),
  },
  {
    name: 'play',
    title: 'Play',
    description: 'Start playback in the editor.',
    input: Schema.Struct({}),
    run: (_input, context) =>
      session.call('transport.set', { action: 'play' }, context),
  },
  {
    name: 'pause',
    title: 'Pause',
    description: 'Pause playback in the editor.',
    input: Schema.Struct({}),
    run: (_input, context) =>
      session.call('transport.set', { action: 'pause' }, context),
  },
  {
    name: 'undo',
    title: 'Undo',
    description: 'Undo one or more editing steps.',
    input: HistoryInput,
    run: (input, context) => session.call('edit.undo', input, context),
  },
  {
    name: 'redo',
    title: 'Redo',
    description: 'Redo one or more editing steps.',
    input: HistoryInput,
    run: (input, context) => session.call('edit.redo', input, context),
  },
]

const withAction = (action: string, input: unknown) => {
  const decoded = Schema.decodeUnknownResult(
    Schema.Record(Schema.String, Schema.Unknown)
  )(input)
  return { action, ...(decoded._tag === 'Success' ? decoded.success : {}) }
}
