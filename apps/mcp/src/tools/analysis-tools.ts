import { AnalyzeMedia } from '@trimo/agent'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

export const createAnalysisTool = (
  session: ReturnType<typeof createSession>
): ToolDefinition => ({
  name: 'analyze_media',
  title: 'Analyze source media',
  description:
    'Measure source audio levels, silence, candidate beats and shot changes. Optionally transcribe with an installed local captions model.',
  input: AnalyzeMedia,
  annotations: { readOnlyHint: true, idempotentHint: true },
  run: (input, context) =>
    session.call('media.analyze', input, { ...context, idleMs: 60_000 }),
})
