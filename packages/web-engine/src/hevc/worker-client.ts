import { packFrame } from './frames.ts'
import type { Init } from './hevc.worker.ts'

type Reply =
  | { type: 'ready' }
  | {
      type: 'output'
      frames: ReturnType<typeof packFrame>[]
      suppressed: { cvsId: number; poc: number }[]
    }
  | { type: 'flushed'; frames: ReturnType<typeof packFrame>[] }
  | { type: 'discarded' }
  | { type: 'error'; message: string }

type Output = {
  frames: ReturnType<typeof packFrame>[]
  suppressed: { cvsId: number; poc: number }[]
}

const MAX_IN_FLIGHT = 4

const spawn = async (workerUrl: string) => {
  if (new URL(workerUrl, location.href).origin === location.origin)
    return new Worker(workerUrl)
  const response = await fetch(workerUrl)
  if (!response.ok)
    throw new Error(`HEVC decode worker: ${workerUrl}: HTTP ${response.status}`)
  const url = URL.createObjectURL(
    new Blob([await response.text()], { type: 'application/javascript' })
  )
  const worker = new Worker(url)
  worker.addEventListener('message', () => URL.revokeObjectURL(url), {
    once: true,
  })
  return worker
}

export class HevcWorkerClient {
  #inFlight = 0
  #wake: (() => void)[] = []
  #flush: {
    resolve: (frames: Output['frames']) => void
    reject: (error: Error) => void
  } | null = null
  #discard: ((error?: Error) => void) | null = null
  #failure: Error | null = null

  #worker: Worker
  #onOutput: (output: Output) => void
  #onError: (error: Error) => void

  private constructor(
    worker: Worker,
    onOutput: (output: Output) => void,
    onError: (error: Error) => void
  ) {
    this.#worker = worker
    this.#onOutput = onOutput
    this.#onError = onError
    worker.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
      switch (data.type) {
        case 'output':
          this.#inFlight--
          this.#wake.shift()?.()
          this.#onOutput({ frames: data.frames, suppressed: data.suppressed })
          break
        case 'flushed':
          this.#flush?.resolve(data.frames)
          this.#flush = null
          break
        case 'discarded':
          this.#discard?.()
          this.#discard = null
          break
        case 'error':
          this.#fail(new Error(data.message))
          break
      }
    })
    worker.addEventListener('error', ({ message }: ErrorEvent) =>
      this.#fail(new Error(`HEVC decode worker: ${message}`))
    )
  }

  static open(
    workerUrl: string,
    init: Init,
    onOutput: (output: Output) => void,
    onError: (error: Error) => void
  ) {
    return new Promise<HevcWorkerClient>((resolve, reject) => {
      void spawn(workerUrl).then(
        (worker) => {
          const failed = (error: unknown) => {
            worker.terminate()
            reject(error)
          }
          worker.addEventListener(
            'message',
            ({ data }: MessageEvent<Reply>) => {
              if (data.type === 'ready')
                resolve(new HevcWorkerClient(worker, onOutput, onError))
              else if (data.type === 'error') failed(new Error(data.message))
            }
          )
          worker.addEventListener('error', ({ message }: ErrorEvent) =>
            failed(new Error(`HEVC decode worker: ${message}`))
          )
          // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker targets have no targetOrigin.
          worker.postMessage({ type: 'init', ...init })
        },
        (error: unknown) => reject(error)
      )
    })
  }

  async decode(data: Uint8Array) {
    if (this.#failure) throw this.#failure
    const buffer = data.slice().buffer
    this.#inFlight++
    this.#worker.postMessage({ type: 'decode', data: buffer }, [buffer])
    while (this.#inFlight >= MAX_IN_FLIGHT && !this.#failure)
      // oxlint-disable-next-line eslint/no-await-in-loop -- The in-flight window is the backpressure.
      await new Promise<void>((resolve) => this.#wake.push(resolve))
    if (this.#failure) throw this.#failure
  }

  flush() {
    if (this.#failure) return Promise.reject(this.#failure)
    return new Promise<Output['frames']>((resolve, reject) => {
      this.#flush = { resolve, reject }
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker targets have no targetOrigin.
      this.#worker.postMessage({ type: 'flush' })
    })
  }

  discard() {
    if (this.#failure) return Promise.reject(this.#failure)
    return new Promise<void>((resolve, reject) => {
      this.#discard = (error) => {
        if (error) reject(error)
        else resolve()
      }
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker targets have no targetOrigin.
      this.#worker.postMessage({ type: 'discard' })
    })
  }

  close() {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Worker targets have no targetOrigin.
    this.#worker.postMessage({ type: 'close' })
    this.#worker.terminate()
  }

  #fail(error: Error) {
    if (this.#failure) return
    this.#failure = error
    this.#worker.terminate()
    this.#discard?.(error)
    this.#discard = null
    this.#flush?.reject(error)
    this.#flush = null
    for (const wake of this.#wake.splice(0)) wake()
    this.#onError(error)
  }
}
