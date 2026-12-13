import { AnalyzeMedia } from '@trimo/agent'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

export const createAnalysisTool = (
  session: ReturnType<typeof createSession>
): ToolDefinition => ({
  name: 'analyze_media',
  title: 'Analyze source media',
  description:
    'Measure source audio levels, loudness (integrated LUFS, loudness range, true peak), silence, candidate beats and shot changes. Pick parts with kinds, tune silence with silenceThresholdDbfs and minSilenceUs, and set wholeAsset to cover the whole file (up to four hours without shots or transcribe). Optionally transcribe with an installed local captions model; transcript.clips places each word on the timeline for every clip that uses the asset.',
  input: AnalyzeMedia,
  annotations: { readOnlyHint: true, idempotentHint: true },
  run: (input, context) =>
    session.call('media.analyze', input, { ...context, idleMs: 60_000 }),
})
