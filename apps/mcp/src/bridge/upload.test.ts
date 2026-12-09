import { afterEach, describe, expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CHUNK_BYTES,
  createSendWindow,
  decodeFrame,
  WINDOW_BYTES,
} from '@trimo/agent'
import { sendUpload, uploadStream } from './upload.js'

class TestSocket extends EventEmitter {
  readonly OPEN = 1
  readyState = this.OPEN
  frames: Uint8Array[] = []
  messages: string[] = []

  send(data: string | Buffer) {
    if (typeof data === 'string') this.messages.push(data)
    else {
      this.frames.push(new Uint8Array(data))
      this.emit('frame')
    }
  }
}

const directories: string[] = []

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true }))
  )
})

describe('upload stream', () => {
  it('sends a byte-exact file in chunks bounded by the credit window', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-upload-'))
    directories.push(directory)
    const path = join(directory, 'sample.mp4')
    const bytes = Buffer.alloc(5 * CHUNK_BYTES, 7)
    await writeFile(path, bytes)
    const socket = new TestSocket()
    const window = createSendWindow(CHUNK_BYTES)
    const stream = uploadStream(path)
    const uploading = sendUpload(
      socket,
      {
        stream: 3,
        name: 'sample.mp4',
        mime: 'video/mp4',
        size: bytes.length,
        source: stream,
      },
      window
    )
    await waitForFrames(socket, 1)
    await Bun.sleep(10)
    expect(socket.frames).toHaveLength(1)
    await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        waitForFrames(socket, index + 1).then(() =>
          window.ack((index + 1) * CHUNK_BYTES)
        )
      )
    )
    await uploading
    expect(socket.frames).toHaveLength(5)
    expect(
      socket.frames.map((frame) => decodeFrame(frame).payload.byteLength)
    ).toEqual(Array(5).fill(CHUNK_BYTES))
    expect(
      Buffer.concat(
        socket.frames.map((frame) => Buffer.from(decodeFrame(frame).payload))
      )
    ).toEqual(bytes)
    expect(socket.messages).toEqual([
      JSON.stringify({ type: 'stream.end', stream: 3 }),
    ])
    expect(WINDOW_BYTES).toBe(CHUNK_BYTES * 8)
  })

  it('aborts a blocked upload and sends stream.abort', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-upload-'))
    directories.push(directory)
    const path = join(directory, 'sample.mp4')
    await writeFile(path, Buffer.alloc(2 * CHUNK_BYTES))
    const socket = new TestSocket()
    const window = createSendWindow(CHUNK_BYTES)
    const controller = new AbortController()
    const uploading = sendUpload(
      socket,
      {
        stream: 8,
        name: 'sample.mp4',
        mime: 'video/mp4',
        size: 2 * CHUNK_BYTES,
        source: uploadStream(path),
      },
      window,
      controller.signal
    )
    await waitForFrames(socket, 1)
    controller.abort()
    await expect(uploading).rejects.toThrow('Upload cancelled')
    expect(JSON.parse(socket.messages[0] ?? 'null')).toMatchObject({
      type: 'stream.abort',
      stream: 8,
    })
  })
})

const waitForFrames = (socket: TestSocket, count: number) =>
  socket.frames.length >= count
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        const check = () => {
          if (socket.frames.length < count) return
          socket.off('frame', check)
          resolve()
        }
        socket.on('frame', check)
      })
