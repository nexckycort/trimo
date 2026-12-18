import { readFile } from '@/storage/opfs'
import { MIX_LIMIT_US, type MixCheck } from './mix-measure'
import type { mixPlan } from './mix-source-plan'
import type { MixRequest, MixResponse } from './mix-worker'

export class MixInputError extends Error {
  readonly reason: 'missing' | 'tooLong' | 'unavailable'

  constructor(reason: MixInputError['reason']) {
    super(reason)
    this.reason = reason
  }
}

const emptyMix: MixCheck = {
  integratedLufs: null,
  loudnessRangeLu: null,
  truePeakDbtp: null,
  loudRegions: [],
}

export async function checkProjectMix(
  plan: ReturnType<typeof mixPlan>,
  signal: AbortSignal,
  onProgress: (progress: number) => void
) {
  if (plan.timeline.durationUs > MIX_LIMIT_US)
    throw new MixInputError('tooLong')
  if (plan.uris.length === 0) return emptyMix
  if (!crossOriginIsolated) throw new MixInputError('unavailable')
  const sources = Object.fromEntries(
    await Promise.all(
      plan.uris.map(async (uri) => {
        const file = await readFile(uri)
        signal.throwIfAborted()
        if (!file) throw new MixInputError('missing')
        return [uri, file] as const
      })
    )
  )
  signal.throwIfAborted()

  const worker = new Worker(new URL('./mix-worker.ts', import.meta.url), {
    type: 'module',
  })
  const listeners = new AbortController()
  try {
    return await new Promise<MixCheck>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
        signal: listeners.signal,
      })
      worker.addEventListener('error', () => reject(new Error('Audio worker')))
      worker.addEventListener('messageerror', () =>
        reject(new Error('Audio worker response'))
      )
      worker.addEventListener(
        'message',
        ({ data }: MessageEvent<MixResponse>) => {
          if ('result' in data) return resolve(data.result)
          if ('failed' in data) return reject(new Error('Cannot decode audio'))
          onProgress(data.progress)
        }
      )
      worker.postMessage(
        { timeline: plan.timeline, sources } satisfies MixRequest,
        []
      )
    })
  } finally {
    listeners.abort()
    worker.terminate()
  }
}
