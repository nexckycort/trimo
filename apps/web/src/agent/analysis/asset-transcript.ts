import { AgentError } from '@trimo/agent'
import type {
  CaptionLanguage,
  WhisperDevice,
  WhisperReply,
  WhisperRequest,
  WhisperSource,
} from '@/editor/captions/whisper-protocol'

export const analyzeTranscript = async (
  source: WhisperSource,
  language: CaptionLanguage,
  signal: AbortSignal,
  progress: (fraction: number, message: string) => void
) => {
  const { runWhisper, detectWhisperDevice } =
    await import('@/editor/captions/whisper-client')
  const run = async (request: WhisperRequest): Promise<WhisperReply> => {
    signal.throwIfAborted()
    const job = runWhisper(request, (fraction) =>
      progress(fraction, 'Transcribing source audio')
    )
    signal.addEventListener('abort', job.cancel, { once: true })
    try {
      const reply = await job.result
      signal.throwIfAborted()
      return reply
    } finally {
      signal.removeEventListener('abort', job.cancel)
    }
  }
  const preferred = await detectWhisperDevice()
  const installed = async (device: WhisperDevice) => {
    const reply = await run({ type: 'check', device })
    return reply.type === 'checked' && reply.cached
  }
  const device = (await installed(preferred))
    ? preferred
    : preferred === 'webgpu' && (await installed('wasm'))
      ? 'wasm'
      : null
  if (!device) return { status: 'model_required' as const }
  const reply = await run({
    type: 'transcribe',
    device,
    language,
    sources: [source],
  })
  if (reply.type !== 'transcribed')
    throw new AgentError('job_failed', 'Local transcription failed')
  return {
    status: 'complete' as const,
    language,
    segments: reply.segments.map((segment) => ({
      ...segment,
      words: segment.words.map((word) => ({
        text: word.text,
        startUs: word.startUs,
        endUs: word.endUs,
      })),
    })),
  }
}
