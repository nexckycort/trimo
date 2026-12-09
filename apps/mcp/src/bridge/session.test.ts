import { describe, expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHUNK_BYTES, decodeFrame } from '@trimo/agent'
import { createSession } from './session.js'
import { uploadStream } from './upload.js'

class TestSocket extends EventEmitter {
  readonly OPEN = 1 as const
  readyState: 1 = this.OPEN
  sent: string[] = []
  frames: Buffer[] = []

  send(message: string | Buffer) {
    if (typeof message === 'string') this.sent.push(message)
    else this.frames.push(Buffer.from(message))
  }

  receive(message: unknown) {
    this.emit('message', Buffer.from(JSON.stringify(message)), false)
  }
}

const socket = () => new TestSocket()
const sent = (editor: TestSocket, index: number) =>
  JSON.parse(editor.sent[index] ?? 'null')

describe('bridge session', () => {
  it('correlates responses with their request ids', async () => {
    const editor = socket()
    const session = createSession(async () => 'http://localhost/#agent=test')
    session.attach(editor, ['state.get'])
    const result = session.call('state.get', {})
    await Bun.sleep(0)
    const request = sent(editor, 0)
    editor.receive({
      type: 'response',
      id: 'unrelated',
      ok: true,
      result: 'wrong',
    })
    editor.receive({
      type: 'response',
      id: request.id,
      ok: true,
      result: { revision: 3 },
    })
    expect(await result).toEqual({ revision: 3 })
  })

  it('resets the idle timeout on progress', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['export.run'])
    const result = session.call('export.run', {}, { idleMs: 40 })
    await Bun.sleep(0)
    const request = sent(editor, 0)
    await Bun.sleep(25)
    editor.receive({ type: 'progress', id: request.id, progress: 50 })
    await Bun.sleep(25)
    editor.receive({
      type: 'response',
      id: request.id,
      ok: true,
      result: 'done',
    })
    expect(await result).toBe('done')
  })

  it('cancels an idle request and sends cancel to the editor', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['state.get'])
    const result = session.call('state.get', {}, { idleMs: 10 })
    await expect(result).rejects.toMatchObject({ code: 'timeout' })
    expect(sent(editor, 1)).toMatchObject({ type: 'cancel' })
  })

  it('sends cancellation and rejects when the signal aborts', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['state.get'])
    const abort = new AbortController()
    const result = session.call('state.get', {}, { signal: abort.signal })
    await Bun.sleep(0)
    abort.abort()
    await expect(result).rejects.toMatchObject({ code: 'cancelled' })
    expect(sent(editor, 1)).toMatchObject({ type: 'cancel' })
  })

  it('rejects in-flight calls on disconnect and accepts a reconnect', async () => {
    const first = socket()
    const next = socket()
    const session = createSession(async () => 'url', 15)
    session.attach(first, ['state.get'])
    const result = session.call('state.get', {})
    await Bun.sleep(0)
    first.emit('close')
    await expect(result).rejects.toMatchObject({ code: 'editor_disconnected' })
    const reconnecting = session.call('state.get', {})
    session.attach(next, ['state.get'])
    await Bun.sleep(0)
    expect(sent(next, 0)).toMatchObject({
      type: 'request',
      command: 'state.get',
    })
    const request = sent(next, 0)
    next.receive({
      type: 'response',
      id: request.id,
      ok: true,
      result: 'reconnected',
    })
    await expect(reconnecting).resolves.toBe('reconnected')
  })

  it('rejects in-flight calls as disconnected when a tab is replaced', async () => {
    const first = socket()
    const next = socket()
    const session = createSession(async () => 'url')
    session.attach(first, ['state.get'])
    const result = session.call('state.get', {})
    await Bun.sleep(0)
    session.attach(next, ['state.get'])
    await expect(result).rejects.toMatchObject({ code: 'editor_disconnected' })
  })

  it('fails with the pairing URL when reconnection does not arrive', async () => {
    const session = createSession(async () => 'http://localhost/#agent=test', 5)
    await expect(session.call('state.get', {})).rejects.toMatchObject({
      code: 'not_connected',
      hint: 'Open http://localhost/#agent=test and call connect',
    })
  })

  it('routes stream acknowledgements to the upload credit window', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-session-upload-'))
    const path = join(directory, 'large.mp4')
    const bytes = Buffer.alloc(9 * CHUNK_BYTES)
    await writeFile(path, bytes)
    try {
      const editor = socket()
      const session = createSession(async () => 'url')
      session.attach(editor, ['edit.apply'])
      const result = session.call(
        'edit.apply',
        {
          uploads: [
            {
              stream: 2,
              name: 'large.mp4',
              mime: 'video/mp4',
              size: bytes.length,
            },
          ],
        },
        {
          uploads: [
            {
              stream: 2,
              name: 'large.mp4',
              mime: 'video/mp4',
              size: bytes.length,
              source: uploadStream(path),
            },
          ],
        }
      )
      await Bun.sleep(50)
      expect(editor.frames).toHaveLength(8)
      const total = editor.frames.reduce(
        (sum, frame) => sum + decodeFrame(frame).payload.byteLength,
        0
      )
      editor.receive({ type: 'stream.ack', stream: 2, bytes: total })
      await Bun.sleep(50)
      expect(editor.frames).toHaveLength(9)
      const request = sent(editor, 0)
      editor.receive({
        type: 'response',
        id: request.id,
        ok: true,
        result: { done: true },
      })
      await expect(result).resolves.toEqual({ done: true })
      expect(editor.sent.map((message) => JSON.parse(message).type)).toContain(
        'stream.end'
      )
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
