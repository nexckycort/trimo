import { afterEach, describe, expect, it } from 'bun:test'
import { open, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHUNK_BYTES, createSendWindow, encodeFrame } from '@trimo/agent'
import { cleanupDownloads, createDownload } from './download.js'

const directories: string[] = []

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true }))
  )
})

describe('download receiver', () => {
  it('writes a byte-exact file and acknowledges under the credit window', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const bytes = Buffer.alloc(5 * CHUNK_BYTES, 9)
    const download = createDownload(path)
    await download.open({
      id: 'request-1',
      stream: 12,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: bytes.length,
    })
    const window = createSendWindow(CHUNK_BYTES)
    const sendChunk = async (offset: number): Promise<void> => {
      if (offset >= bytes.length) return
      const chunk = bytes.subarray(offset, offset + CHUNK_BYTES)
      await window.reserve(chunk.length)
      const ack = await download.write(encodeFrame(12, chunk))
      if (!ack) throw new Error('Expected a download acknowledgement')
      window.ack(ack.bytes)
      await sendChunk(offset + CHUNK_BYTES)
    }
    await sendChunk(0)
    await download.end(12)
    await download.completed
    expect(await readFile(path)).toEqual(bytes)
    expect(download.received).toBe(bytes.length)
  })

  it('removes the part file and rejects when the stream is aborted', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const download = createDownload(path)
    await download.open({
      id: 'request-2',
      stream: 13,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 4,
    })
    await download.write(encodeFrame(13, new Uint8Array([1, 2])))
    await download.abort(13, 'cancelled')
    await expect(download.completed).rejects.toThrow('cancelled')
    await expect(stat(`${path}.part`)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('serializes concurrent frame writes and counts every acknowledgement', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const download = createDownload(path)
    await download.open({
      id: 'request-3',
      stream: 14,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 6,
    })
    const acks = await Promise.all([
      download.write(encodeFrame(14, new Uint8Array([1, 2, 3]))),
      download.write(encodeFrame(14, new Uint8Array([4, 5, 6]))),
    ])
    expect(acks.map((ack) => ack.bytes)).toEqual([3, 6])
    await download.end(14)
    expect(await readFile(path)).toEqual(Buffer.from([1, 2, 3, 4, 5, 6]))
  })

  it('handles queued write rejections after an interrupted stream', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const download = createDownload(join(directory, 'export.mp4'))
    await download.open({
      id: 'request-interrupted',
      stream: 24,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 2 * CHUNK_BYTES,
    })
    const first = download.write(encodeFrame(24, new Uint8Array([1])))
    const second = download.write(encodeFrame(24, new Uint8Array([2])))
    await download.cancel(new Error('Editor disconnected'))
    await expect(Promise.all([first, second])).rejects.toThrow(
      'no matching open stream'
    )
    await expect(download.completed).rejects.toThrow('Editor disconnected')
  })

  it('preserves an existing part file when this download cannot create it', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    await writeFile(`${path}.part`, Buffer.from('another download'))
    const download = createDownload(path)
    await expect(
      download.open({
        id: 'request-4',
        stream: 15,
        name: 'export.mp4',
        mime: 'video/mp4',
        size: 1,
      })
    ).rejects.toMatchObject({ code: 'EEXIST' })
    await expect(readFile(`${path}.part`)).resolves.toEqual(
      Buffer.from('another download')
    )
  })

  it('keeps a concurrent download from deleting the first download part', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const first = createDownload(path)
    await first.open({
      id: 'request-first',
      stream: 21,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 1,
    })
    const second = createDownload(path)
    await expect(
      second.open({
        id: 'request-second',
        stream: 22,
        name: 'export.mp4',
        mime: 'video/mp4',
        size: 1,
      })
    ).rejects.toMatchObject({ code: 'EEXIST' })
    await expect(readFile(`${path}.part`)).resolves.toEqual(Buffer.alloc(0))
    await first.write(encodeFrame(21, new Uint8Array([7])))
    await first.end(21)
    await expect(readFile(path)).resolves.toEqual(Buffer.from([7]))
  })

  it('waits for a pending part-file open before completing shutdown cleanup', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    let releaseOpen!: () => void
    const openGate = new Promise<void>((resolve) => {
      releaseOpen = resolve
    })
    const download = createDownload(path, {
      openPart: async (...args) => {
        await openGate
        return open(...args)
      },
    })
    const opening = download.open({
      id: 'request-pending',
      stream: 23,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 1,
    })
    await Promise.resolve()
    const cleanup = cleanupDownloads()
    releaseOpen()
    await Promise.allSettled([opening, cleanup])
    await expect(download.completed).rejects.toThrow('shutting down')
    await expect(stat(`${path}.part`)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('removes an owned part file during shutdown cleanup', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const download = createDownload(path)
    await download.open({
      id: 'request-5',
      stream: 16,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 4,
    })
    await download.write(encodeFrame(16, new Uint8Array([1, 2])))
    await cleanupDownloads()
    await expect(download.completed).rejects.toThrow('shutting down')
    await expect(stat(`${path}.part`)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})

it.each([false, true])(
  'honors overwrite=%s when a file appears during rendering',
  async (overwrite) => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-publish-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const download = createDownload(path, { overwrite })
    await download.open({
      id: 'request',
      stream: 1,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 1,
    })
    await download.write(encodeFrame(1, Buffer.from('A')))
    await writeFile(path, 'B')
    if (overwrite) await download.end(1)
    else
      await expect(download.end(1)).rejects.toMatchObject({
        code: 'file_exists',
      })
    expect(await readFile(path, 'utf8')).toBe(overwrite ? 'A' : 'B')
    await expect(stat(`${path}.part`)).rejects.toMatchObject({ code: 'ENOENT' })
  }
)
