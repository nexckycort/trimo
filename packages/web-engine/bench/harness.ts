import type { createEngine, FrameEvent } from '../src/index.ts'

type Engine = ReturnType<typeof createEngine>

export const now = () => performance.timeOrigin + performance.now()

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

export const nextAnimation = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve))

export const round = (value: number) => Math.round(value * 100) / 100

export const distribution = (samples: number[]) => {
  const sorted = [...samples].sort((a, b) => a - b)
  const percentile = (p: number) =>
    round(sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? Number.NaN)
  return {
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: round(sorted.at(-1) ?? Number.NaN),
  }
}

export const measureMemory = async () => {
  const performanceWithMemory = performance as Performance & {
    measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>
  }
  if (!performanceWithMemory.measureUserAgentSpecificMemory) return null
  return Promise.race([
    performanceWithMemory.measureUserAgentSpecificMemory().then(
      (result) => result.bytes,
      () => null
    ),
    sleep(5_000).then(() => null),
  ])
}

export const mountCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  document.querySelector('#preview')!.replaceChildren(canvas)
  return canvas
}

export const watchFrames = (engine: Engine) => {
  const listeners = new Set<(frame: FrameEvent) => void>()
  let failure: Error | undefined
  let rejectFrame: ((error: Error) => void) | undefined
  engine.onFrame((frame) => listeners.forEach((listener) => listener(frame)))
  engine.onError((error) => {
    failure = error
    rejectFrame?.(error)
  })
  return {
    get error() {
      return failure
    },
    listen(listener: (frame: FrameEvent) => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    measure(
      action: () => void,
      predicate: (frame: FrameEvent) => boolean = () => true
    ) {
      return new Promise<{ ms: number; frame: FrameEvent }>(
        (resolve, reject) => {
          if (failure) {
            reject(failure)
            return
          }
          const started = now()
          const stop = (): void => {
            clearTimeout(timer)
            listeners.delete(check)
            rejectFrame = undefined
          }
          const timer = setTimeout(() => {
            stop()
            reject(new Error('Timed out waiting for a frame'))
          }, 8_000)
          const check = (frame: FrameEvent) => {
            if (!predicate(frame)) return
            stop()
            resolve({ ms: frame.submittedAtMs - started, frame })
          }
          rejectFrame = (error) => {
            stop()
            reject(error)
          }
          listeners.add(check)
          action()
        }
      )
    },
  }
}
