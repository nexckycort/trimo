import { describe, expect, it } from 'bun:test'
import { encodeFrame } from '@trimo/agent'
import { createInboundStreams } from './inbound-stream'

const upload = {
  stream: 4,
  assetId: 'asset-1',
  path: 'media/asset-1.mp4',
  name: 'clip.mp4',
  mime: 'video/mp4',
  size: 4,
}

describe('inbound media streams', () => {
  it('exposes only the stream lifecycle operations', () => {
    const streams = createInboundStreams(
      async () => ({
        write: async () => undefined,
        close: async () => undefined,
        abort: async () => undefined,
      }),
      async () => undefined
    )
    expect(Object.keys(streams).sort()).toEqual([
      'abort',
      'end',
      'register',
      'write',
    ])
  })

  it('acknowledges bytes only after the sink writes them', async () => {
    const chunks: Uint8Array[] = []
    let releaseWrite!: () => void
    let startWrite!: () => void
    const writeStarted = new Promise<void>((resolve) => {
      startWrite = resolve
    })
    const writeGate = new Promise<void>((resolve) => {
      releaseWrite = resolve
    })
    const streams = createInboundStreams(
      async () => ({
        write: async (chunk) => {
          startWrite()
          await writeGate
          chunks.push(chunk)
        },
        close: async () => undefined,
        abort: async () => undefined,
      }),
      async () => undefined
    )
    const stored = streams.register([upload])
    const writing = streams.write(
      encodeFrame(upload.stream, new Uint8Array([1, 2, 3, 4]))
    )
    let acknowledged = false
    void writing.then(() => {
      acknowledged = true
    })
    await writeStarted
    await Promise.resolve()
    expect(acknowledged).toBe(false)
    releaseWrite()
    await expect(writing).resolves.toEqual({ stream: 4, bytes: 4 })
    await streams.end(upload.stream)
    await expect(stored).resolves.toEqual([
      {
        assetId: upload.assetId,
        path: upload.path,
        name: upload.name,
        mime: upload.mime,
        size: upload.size,
      },
    ])
    expect(chunks).toEqual([new Uint8Array([1, 2, 3, 4])])
  })

  it('rejects incomplete uploads and removes their partial file', async () => {
    const removed: string[] = []
    const streams = createInboundStreams(
      async () => ({
        write: async () => undefined,
        close: async () => undefined,
        abort: async () => undefined,
      }),
      async (path) => {
        removed.push(path)
      }
    )
    const stored = streams.register([upload])
    await streams.write(encodeFrame(upload.stream, new Uint8Array([1, 2])))
    await streams.end(upload.stream)
    await expect(stored).rejects.toThrow(
      'Upload ended before its declared size'
    )
    expect(removed).toEqual([upload.path])
  })

  it('rejects the upload and removes its file when a sink write fails', async () => {
    const removed: string[] = []
    const streams = createInboundStreams(
      async () => ({
        write: async () => {
          throw new DOMException('Storage full', 'QuotaExceededError')
        },
        close: async () => undefined,
        abort: async () => undefined,
      }),
      async (path) => {
        removed.push(path)
      }
    )
    const stored = streams.register([upload])
    const storedFailure = stored.then(
      () => null,
      (error: unknown) => error
    )
    await expect(
      streams.write(encodeFrame(upload.stream, new Uint8Array([1, 2])))
    ).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(await storedFailure).toMatchObject({ name: 'QuotaExceededError' })
    expect(removed).toEqual([upload.path])
  })

  it('aborts and removes a partial file when the request is cancelled', async () => {
    const removed: string[] = []
    const controller = new AbortController()
    let aborted = false
    const streams = createInboundStreams(
      async () => ({
        write: async () => undefined,
        close: async () => undefined,
        abort: async () => {
          aborted = true
        },
      }),
      async (path) => {
        removed.push(path)
      }
    )
    const stored = streams.register([upload], controller.signal)
    controller.abort()
    await expect(stored).rejects.toThrow('Upload cancelled')
    await Promise.resolve()
    expect(aborted).toBe(true)
    expect(removed).toEqual([upload.path])
  })
})
