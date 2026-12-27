import { MAX_CUBE_BYTES, parseCube, type CubeLut } from '@trimo/core'
import type { KeyedMedia, MediaRef } from '../protocol.ts'
import { isStoredLut } from './sources.ts'

export const cubeTexels = (cube: CubeLut) => {
  const texels = new Uint8Array(cube.size ** 3 * 4)
  for (let index = 0; index < texels.length; index += 4) {
    const rgb = (index / 4) * 3
    texels[index] = Math.round(cube.values[rgb]! * 255)
    texels[index + 1] = Math.round(cube.values[rgb + 1]! * 255)
    texels[index + 2] = Math.round(cube.values[rgb + 2]! * 255)
    texels[index + 3] = 255
  }
  return texels
}

export const uploadCube = (device: GPUDevice, cube: CubeLut) => {
  const size = [cube.size, cube.size, cube.size]
  const texels = cubeTexels(cube)
  const texture = device.createTexture({
    dimension: '3d',
    size,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
  })
  try {
    device.queue.writeTexture(
      { texture },
      texels,
      { bytesPerRow: cube.size * 4, rowsPerImage: cube.size },
      size
    )
  } catch (error) {
    texture.destroy()
    throw error
  }
  return texture
}

const fetchCube = async (media: MediaRef, signal: AbortSignal) => {
  signal.throwIfAborted()
  if (typeof media !== 'string') {
    return media.size <= MAX_CUBE_BYTES ? media.text() : ''
  }
  if (isStoredLut(media)) {
    const root = await navigator.storage.getDirectory()
    const folder = await root.getDirectoryHandle('luts')
    const handle = await folder.getFileHandle(media.slice('luts/'.length))
    const blob = await handle.getFile()
    return blob.size <= MAX_CUBE_BYTES ? blob.text() : ''
  }
  const response = await fetch(media, { signal })
  if (!response.ok) return ''
  const blob = await response.blob()
  return blob.size <= MAX_CUBE_BYTES ? blob.text() : ''
}

type Entry = {
  key: string
  abort: AbortController
  ready: Promise<void>
  texture?: GPUTexture
  view?: GPUTextureView
}

export const createLutCache = (device: GPUDevice) => {
  const entries = new Map<string, Entry>()
  let onSettled: ((uri: string) => void) | undefined
  return {
    configure(
      sources: ReadonlyMap<string, KeyedMedia>,
      settled?: (uri: string) => void,
      signal?: AbortSignal
    ) {
      onSettled = settled
      entries.forEach((entry, uri) => {
        if (sources.get(uri)?.key === entry.key) return
        entry.abort.abort()
        entry.texture?.destroy()
        entries.delete(uri)
      })
      const pending: Promise<void>[] = []
      sources.forEach((source, uri) => {
        const cached = entries.get(uri)
        if (cached) {
          pending.push(cached.ready)
          return
        }
        const abort = new AbortController()
        const entry: Entry = {
          key: source.key,
          abort,
          ready: fetchCube(
            source.media,
            signal ? AbortSignal.any([signal, abort.signal]) : abort.signal
          )
            .then((text) => {
              if (abort.signal.aborted || signal?.aborted || !text) return
              const parsed = parseCube(text)
              if (parsed._tag === 'Invalid') return
              entry.texture = uploadCube(device, parsed.lut)
              entry.view = entry.texture.createView()
            })
            .catch(() => {
              entry.texture?.destroy()
              delete entry.texture
            })
            .finally(() => {
              if (!abort.signal.aborted && !signal?.aborted) onSettled?.(uri)
            }),
        }
        entries.set(uri, entry)
        pending.push(entry.ready)
      })
      return Promise.all(pending).then(() =>
        [...sources.keys()].find((uri) => !entries.get(uri)?.view)
      )
    },
    get: (uri: string) => entries.get(uri),
    dispose() {
      onSettled = undefined
      entries.forEach((entry) => {
        entry.abort.abort()
        entry.texture?.destroy()
      })
      entries.clear()
    },
  }
}
