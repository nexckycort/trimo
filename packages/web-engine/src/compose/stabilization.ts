import {
  type Correction,
  type EngineSegment,
  sampleStabilization,
  type Stabilization,
} from '@trimo/core'

export const STABILIZE_OFFSET = 24
export const STABILIZE_FLOATS = 8

export const createStabilizations = (
  load: (uri: string) => Promise<Stabilization | null> = loadInWorker
) => {
  const files = new Map<string, Stabilization | null>()
  const loads = new Map<string, Promise<void>>()
  const wanted = { uris: new Set<string>() }
  const start = async (uri: string, wake?: () => void) => {
    const file = await load(uri).catch(() => null)
    loads.delete(uri)
    if (!wanted.uris.has(uri)) return
    files.set(uri, file)
    wake?.()
  }
  return {
    async configure(
      segments: readonly Pick<EngineSegment, 'stabilize'>[],
      wake?: () => void,
      signal?: AbortSignal
    ) {
      wanted.uris = new Set(
        segments.flatMap((segment) => segment.stabilize?.uri ?? [])
      )
      files.forEach((_, uri) => {
        if (!wanted.uris.has(uri)) files.delete(uri)
      })
      await Promise.all(
        [...wanted.uris]
          .filter((uri) => !files.get(uri))
          .map((uri) => {
            const loading = loads.get(uri) ?? start(uri, wake)
            loads.set(uri, loading)
            return loading
          })
      )
      signal?.throwIfAborted()
    },
    get: (uri: string | undefined) => (uri ? files.get(uri) : undefined),
  }
}

export const writeStabilization = (
  out: Float32Array,
  file: Stabilization | null | undefined,
  timeUs: number,
  aspect: number,
  correction: Correction
) => {
  if (!file) {
    out.fill(0, STABILIZE_OFFSET, STABILIZE_OFFSET + STABILIZE_FLOATS)
    out[STABILIZE_OFFSET] = 1
    out[STABILIZE_OFFSET + 5] = 1
    return
  }
  sampleStabilization(file, timeUs, correction)
  const zoom = file.zoom * correction.scale
  const cos = Math.cos(correction.rotation) / zoom
  const sin = Math.sin(correction.rotation) / zoom
  const x = 0.5 + correction.tx
  const y = 0.5 + correction.ty
  out[STABILIZE_OFFSET] = cos
  out[STABILIZE_OFFSET + 1] = sin / aspect
  out[STABILIZE_OFFSET + 2] = 0.5 - cos * x - (sin / aspect) * y
  out[STABILIZE_OFFSET + 3] = 0
  out[STABILIZE_OFFSET + 4] = -sin * aspect
  out[STABILIZE_OFFSET + 5] = cos
  out[STABILIZE_OFFSET + 6] = 0.5 + sin * aspect * x - cos * y
  out[STABILIZE_OFFSET + 7] = 0
}

const loadInWorker = (uri: string) =>
  new Promise<Stabilization | null>((resolve) => {
    const worker = new Worker(
      new URL('./stabilization.worker.ts', import.meta.url),
      { type: 'module' }
    )
    const finish = (file: Stabilization | null) => {
      worker.terminate()
      resolve(file)
    }
    worker.addEventListener(
      'message',
      (event: MessageEvent<Stabilization | null>) => finish(event.data)
    )
    worker.addEventListener('messageerror', () => finish(null))
    worker.addEventListener('error', () => finish(null))
    worker.postMessage(uri, [])
  })
