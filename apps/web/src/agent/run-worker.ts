import { AgentError, type ErrorCode } from '@trimo/agent'

export const runWorker = async <Result>(
  worker: Worker,
  request: unknown,
  signal: AbortSignal,
  errors: { task: string; result: ErrorCode; worker: ErrorCode }
) => {
  const cancel = () =>
    new AgentError('cancelled', `The ${errors.task} was cancelled`)
  const { promise, resolve, reject } = Promise.withResolvers<Result>()
  const abort = () => reject(cancel())
  try {
    if (signal.aborted) throw cancel()
    signal.addEventListener('abort', abort, { once: true })
    worker.addEventListener(
      'message',
      ({ data }: MessageEvent<{ result: Result } | { error: string }>) => {
        if ('result' in data) resolve(data.result)
        else reject(new AgentError(errors.result, data.error))
      },
      { once: true }
    )
    worker.addEventListener(
      'error',
      () =>
        reject(
          new AgentError(errors.worker, `The ${errors.task} worker failed`)
        ),
      { once: true }
    )
    worker.postMessage(request, [])
    return await promise
  } finally {
    worker.terminate()
    signal.removeEventListener('abort', abort)
  }
}
