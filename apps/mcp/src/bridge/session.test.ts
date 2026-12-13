import { afterEach, describe, expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHUNK_BYTES, decodeFrame, encodeFrame } from '@trimo/agent'
import { createMediaTools } from '../tools/media-tools.js'
import { createOutputTools } from '../tools/output-tools.js'
import { createDownload } from './download.js'
import { createSession } from './session.js'
import { uploadStream } from './upload.js'

const directories: string[] = []

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true }))
  )
})

class TestSocket extends EventEmitter {
  readonly OPEN = 1 as const
  readyState: number = this.OPEN
  sent: string[] = []
  frames: Buffer[] = []

  send(message: string | Buffer) {
    if (typeof message === 'string') this.sent.push(message)
    else this.frames.push(Buffer.from(message))
    this.emit('outbound')
  }

  receive(message: unknown) {
    this.emit('message', Buffer.from(JSON.stringify(message)), false)
  }

  receiveFrame(frame: Uint8Array) {
    this.emit('message', Buffer.from(frame), true)
  }
}

const socket = () => new TestSocket()
const sent = (editor: TestSocket, index: number) =>
  JSON.parse(editor.sent[index] ?? 'null')
const waitForOutbound = async (editor: TestSocket, ready: () => boolean) => {
  if (ready()) return
  await new Promise<void>((resolve) => {
    const check = () => {
      if (!ready()) return
      editor.off('outbound', check)
      resolve()
    }
    editor.on('outbound', check)
  })
}
const fakeScheduler = () => {
  const timers: { fire: () => void; active: boolean }[] = []
  return {
    timers,
    schedule: (callback: () => void) => {
      const timer = { active: true, fire: () => timer.active && callback() }
      timers.push(timer)
      return () => {
        timer.active = false
      }
    },
  }
}
const fireTimer = (clock: ReturnType<typeof fakeScheduler>, index: number) => {
  const timer = clock.timers[index]
  if (!timer) throw new Error('Expected a scheduled timer')
  timer.fire()
}

describe('bridge session', () => {
  it('ignores malformed binary frames without crashing', () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, [])
    expect(() => editor.receiveFrame(new Uint8Array([1, 2, 3]))).not.toThrow()
  })

  it('enforces permissions before sending requests and cancels pending requests on revocation', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(
      editor,
      ['state.get', 'edit.apply', 'export.run'],
      undefined,
      [],
      { edit: true, export: false }
    )
    await expect(session.call('export.run', {})).rejects.toMatchObject({
      code: 'permission_denied',
    })
    expect(editor.sent).toHaveLength(0)
    const edit = session.call('edit.apply', {})
    await waitForOutbound(editor, () => editor.sent.length === 1)
    editor.receive({
      type: 'access.changed',
      access: { edit: false, export: false },
    })
    await expect(edit).rejects.toMatchObject({ code: 'permission_denied' })
    await expect(session.call('edit.apply', {})).rejects.toMatchObject({
      code: 'permission_denied',
    })
    const read = session.call('state.get', {})
    await waitForOutbound(editor, () => editor.sent.length === 2)
    editor.receive({
      type: 'response',
      id: sent(editor, 1).id,
      ok: true,
      result: { revision: 1 },
    })
    expect(await read).toEqual({ revision: 1 })
  })

  it.each([
    [
      'import_media',
      createMediaTools,
      { paths: ['/missing/trimo-source.mp4'] },
    ],
    [
      'export_video',
      createOutputTools,
      { outputPath: '/missing/trimo-export.mp4' },
    ],
  ] as const)(
    '%s waits for an authorized editor before touching local paths',
    async (name, create, input) => {
      const session = createSession(async () => 'url')
      const tool = create(session).find((entry) => entry.name === name)
      if (!tool) throw new Error(`Missing tool ${name}`)
      const result = tool.run(input, {})
      await Promise.resolve()
      session.attach(socket(), ['edit.apply', 'export.run'], undefined, [], {
        edit: false,
        export: false,
      })
      await expect(result).rejects.toMatchObject({ code: 'permission_denied' })
    }
  )

  it('correlates responses with their request ids', async () => {
    const editor = socket()
    const session = createSession(async () => 'http://localhost/#agent=test')
    session.attach(editor, ['state.get'])
    const result = session.call('state.get', {})
    await waitForOutbound(editor, () => editor.sent.length > 0)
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

  it('refuses a feature the connected editor did not advertise', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['edit.apply'])
    await expect(
      session.call(
        'edit.apply',
        { dryRun: true },
        { features: ['edit.dryRun'] }
      )
    ).rejects.toMatchObject({ code: 'unsupported_by_editor' })
    expect(editor.sent).toEqual([])
  })

  it('sends a feature request to an editor that advertised it', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['edit.apply'], undefined, ['edit.dryRun'])
    void session.call(
      'edit.apply',
      { dryRun: true },
      { features: ['edit.dryRun'] }
    )
    await waitForOutbound(editor, () => editor.sent.length > 0)
    expect(sent(editor, 0)).toMatchObject({
      command: 'edit.apply',
      params: { dryRun: true },
    })
  })

  it('resets the idle timeout on progress', async () => {
    const editor = socket()
    const clock = fakeScheduler()
    const session = createSession(async () => 'url', 5_000, clock.schedule)
    session.attach(editor, ['export.run'])
    const result = session.call('export.run', {}, { idleMs: 40 })
    await waitForOutbound(editor, () => editor.sent.length > 0)
    const request = sent(editor, 0)
    editor.receive({ type: 'progress', id: request.id, progress: 50 })
    expect(clock.timers).toHaveLength(2)
    fireTimer(clock, 0)
    fireTimer(clock, 1)
    await expect(result).rejects.toMatchObject({ code: 'timeout' })
  })

  it('cancels an idle request and sends cancel to the editor', async () => {
    const editor = socket()
    const clock = fakeScheduler()
    const session = createSession(async () => 'url', 5_000, clock.schedule)
    session.attach(editor, ['state.get'])
    const result = session.call('state.get', {}, { idleMs: 10 })
    await waitForOutbound(editor, () => editor.sent.length > 0)
    fireTimer(clock, 0)
    await expect(result).rejects.toMatchObject({ code: 'timeout' })
    expect(sent(editor, 1)).toMatchObject({ type: 'cancel' })
  })

  it('sends cancellation and rejects when the signal aborts', async () => {
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['state.get'])
    const abort = new AbortController()
    const result = session.call('state.get', {}, { signal: abort.signal })
    await waitForOutbound(editor, () => editor.sent.length > 0)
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
    await waitForOutbound(first, () => first.sent.length > 0)
    first.emit('close')
    await expect(result).rejects.toMatchObject({ code: 'editor_disconnected' })
    const reconnecting = session.call('state.get', {})
    session.attach(next, ['state.get'])
    await waitForOutbound(next, () => next.sent.length > 0)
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
    await waitForOutbound(first, () => first.sent.length > 0)
    session.attach(next, ['state.get'])
    await expect(result).rejects.toMatchObject({ code: 'editor_disconnected' })
  })

  it('fails with the pairing URL when reconnection does not arrive', async () => {
    const clock = fakeScheduler()
    const session = createSession(
      async () => 'http://localhost/#agent=test',
      5,
      clock.schedule
    )
    const call = session.call('state.get', {})
    await Promise.resolve()
    fireTimer(clock, 0)
    await expect(call).rejects.toMatchObject({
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
      await waitForOutbound(editor, () => editor.frames.length >= 8)
      expect(editor.frames).toHaveLength(8)
      const total = editor.frames.reduce(
        (sum, frame) => sum + decodeFrame(frame).payload.byteLength,
        0
      )
      editor.receive({ type: 'stream.ack', stream: 2, bytes: total })
      await waitForOutbound(editor, () => editor.frames.length >= 9)
      await waitForOutbound(editor, () =>
        editor.sent.some((message) => JSON.parse(message).type === 'stream.end')
      )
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

  it('writes download frames before acknowledging and completes on stream.end', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-session-download-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['export.run'])
    const download = createDownload(path)
    const result = session.call('export.run', {}, { download })
    await waitForOutbound(editor, () => editor.sent.length > 0)
    const request = sent(editor, 0)
    editor.receive({
      type: 'stream.open',
      id: request.id,
      stream: 23,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 4,
    })
    editor.receiveFrame(encodeFrame(23, new Uint8Array([1, 2, 3, 4])))
    await waitForOutbound(editor, () =>
      editor.sent.some((message) => JSON.parse(message).type === 'stream.ack')
    )
    expect(sent(editor, 1)).toEqual({
      type: 'stream.ack',
      stream: 23,
      bytes: 4,
    })
    editor.receive({ type: 'stream.end', stream: 23 })
    await download.completed
    editor.receive({
      type: 'response',
      id: request.id,
      ok: true,
      result: { name: 'export.mp4', bytes: 4 },
    })
    await expect(result).resolves.toEqual({ name: 'export.mp4', bytes: 4 })
    expect(await readFile(path)).toEqual(Buffer.from([1, 2, 3, 4]))
  })

  it('preserves an active export when a second overwrite receives busy', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-busy-'))
    directories.push(directory)
    const path = join(directory, 'export.mp4')
    const first = createDownload(path)
    await first.open({
      id: 'first',
      stream: 10,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 1,
    })
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['export.run'])
    const tool = createOutputTools(session).find(
      (entry) => entry.name === 'export_video'
    )
    if (!tool) throw new Error('Missing export tool')
    const second = tool.run({ outputPath: path, overwrite: true }, {})
    await waitForOutbound(editor, () => editor.sent.length > 0)
    editor.receive({
      type: 'response',
      id: sent(editor, 0).id,
      ok: false,
      error: { code: 'busy', message: 'Export in progress' },
    })
    await expect(second).rejects.toMatchObject({ code: 'busy' })
    await first.write(encodeFrame(10, Buffer.from('A')))
    await first.end(10)
    expect(await readFile(path, 'utf8')).toBe('A')
  })
  it('cancels a download when the editor rejects an export', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-session-download-'))
    directories.push(directory)
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['export.run'])
    const download = createDownload(join(directory, 'export.mp4'))
    const result = session.call('export.run', {}, { download })
    await waitForOutbound(editor, () => editor.sent.length > 0)
    const request = sent(editor, 0)
    editor.receive({
      type: 'response',
      id: request.id,
      ok: false,
      error: { code: 'unsupported_export', message: 'Export is unsupported' },
    })
    await expect(result).rejects.toMatchObject({ code: 'unsupported_export' })
    await expect(download.completed).rejects.toThrow('Download finished')
  })

  for (const delay of [0, 2])
    it(`cleans a cancelled export at ${delay} ms`, async () => {
      const directory = await mkdtemp(join(tmpdir(), 'trimo-session-cancel-'))
      directories.push(directory)
      const editor = socket()
      const session = createSession(async () => 'url')
      session.attach(editor, ['export.run'])
      const download = createDownload(join(directory, 'export.mp4'))
      const controller = new AbortController()
      const result = session.call(
        'export.run',
        {},
        { download, signal: controller.signal }
      )
      await waitForOutbound(editor, () => editor.sent.length > 0)
      const request = sent(editor, 0)
      editor.receive({
        type: 'stream.open',
        id: request.id,
        stream: 25,
        name: 'export.mp4',
        mime: 'video/mp4',
        size: 1,
      })
      await new Promise((resolve) => setTimeout(resolve, delay))
      controller.abort()
      await expect(result).rejects.toMatchObject({ code: 'cancelled' })
      await expect(download.completed).rejects.toThrow()
      await expect(
        stat(join(directory, 'export.mp4.part'))
      ).rejects.toMatchObject({ code: 'ENOENT' })
    })

  it('survives an editor closing during an export download', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-session-disconnect-'))
    directories.push(directory)
    const editor = socket()
    const session = createSession(async () => 'url')
    session.attach(editor, ['export.run'])
    const download = createDownload(join(directory, 'export.mp4'))
    const result = session.call('export.run', {}, { download })
    await waitForOutbound(editor, () => editor.sent.length > 0)
    const request = sent(editor, 0)
    editor.receive({
      type: 'stream.open',
      id: request.id,
      stream: 26,
      name: 'export.mp4',
      mime: 'video/mp4',
      size: 2 * CHUNK_BYTES,
    })
    editor.receiveFrame(encodeFrame(26, Buffer.alloc(CHUNK_BYTES)))
    editor.receiveFrame(encodeFrame(26, Buffer.alloc(CHUNK_BYTES)))
    editor.readyState = 3
    editor.emit('close')
    await expect(result).rejects.toMatchObject({ code: 'editor_disconnected' })
    await expect(download.completed).rejects.toThrow()
    await expect(
      stat(join(directory, 'export.mp4.part'))
    ).rejects.toMatchObject({ code: 'ENOENT' })
    expect(editor.readyState).toBe(3)
  })
})
