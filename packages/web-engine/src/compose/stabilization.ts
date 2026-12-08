import {
  type Correction,
  decodeStabilization,
  type EngineSegment,
  sampleStabilization,
  type Stabilization,
} from '@trimo/core'

export const STABILIZE_OFFSET = 24
export const STABILIZE_FLOATS = 8

export const createStabilizations = (
  read: (uri: string) => Promise<string> = readOpfsText
) => {
  const files = new Map<string, Stabilization | null | undefined>()
  return {
    configure(
      segments: readonly Pick<EngineSegment, 'stabilize'>[],
      wake?: () => void,
      signal?: AbortSignal
    ) {
      const uris = new Set(
        segments.flatMap((segment) => segment.stabilize?.uri ?? [])
      )
      files.forEach((_, uri) => {
        if (!uris.has(uri)) files.delete(uri)
      })
      return Promise.all(
        [...uris]
          .filter((uri) => files.get(uri) === null || !files.has(uri))
          .map(async (uri) => {
            files.set(uri, undefined)
            const text = await read(uri).catch(() => null)
            files.set(uri, text === null ? null : decodeStabilization(text))
            signal?.throwIfAborted()
            wake?.()
          })
      )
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

const readOpfsText = async (path: string) => {
  const parts = path.split('/')
  const name = parts.pop() ?? ''
  const folder = await parts.reduce<Promise<FileSystemDirectoryHandle>>(
    async (parent, part) => (await parent).getDirectoryHandle(part),
    navigator.storage.getDirectory()
  )
  return (await (await folder.getFileHandle(name)).getFile()).text()
}
