import type { WhisperReply, WhisperRequest } from './whisper-protocol'

export type WhisperJob = {
  result: Promise<WhisperReply>
  cancel: () => void
}

export const runWhisper = (
  request: WhisperRequest,
  onProgress: (progress: number) => void = () => {}
): WhisperJob => {
  const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), {
    type: 'module',
  })
  const settled = Promise.withResolvers<WhisperReply>()
  const done = (reply: WhisperReply) => {
    worker.terminate()
    settled.resolve(reply)
  }
  worker.addEventListener('message', (event: MessageEvent<WhisperReply>) => {
    if (event.data.type === 'progress') onProgress(event.data.progress)
    else done(event.data)
  })
  worker.addEventListener('error', () => done({ type: 'failed' }))
  worker.postMessage(request, [])
  return {
    result: settled.promise,
    cancel: () => done({ type: 'cancelled' }),
  }
}

export const detectWhisperDevice = async () => {
  const gpu = 'gpu' in navigator ? navigator.gpu : undefined
  const adapter = await gpu?.requestAdapter().catch(() => null)
  return adapter ? ('webgpu' as const) : ('wasm' as const)
}
