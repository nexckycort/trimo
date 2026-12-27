import { afterEach, describe, expect, it } from 'bun:test'
import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EDITOR_FEATURES, encodeFrame } from '@trimo/agent'
import { Schema } from 'effect'
import { createSession } from '../bridge/session.js'
import { createOutputTools } from './output-tools.js'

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

  send(message: string | Buffer) {
    if (typeof message === 'string') this.sent.push(message)
    this.emit('outbound')
  }

  receive(message: unknown) {
    this.emit('message', Buffer.from(JSON.stringify(message)), false)
  }

  receiveFrame(frame: Uint8Array) {
    this.emit('message', Buffer.from(frame), true)
  }
}

const sent = (editor: TestSocket, index: number) =>
  JSON.parse(editor.sent[index] ?? 'null')

const waitForOutbound = (editor: TestSocket, ready: () => boolean) =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (!ready()) return
      editor.off('outbound', check)
      resolve()
    }
    if (ready()) resolve()
    else editor.on('outbound', check)
  })

const setup = async () => {
  const directory = await mkdtemp(join(tmpdir(), 'trimo-output-tools-'))
  directories.push(directory)
  const editor = new TestSocket()
  const session = createSession(async () => 'url')
  session.attach(
    editor,
    ['export.run'],
    undefined,
    Object.values(EDITOR_FEATURES)
  )
  const tool = createOutputTools(session).find(
    (entry) => entry.name === 'export_video'
  )
  if (!tool) throw new Error('Missing export tool')
  return { directory, editor, tool }
}

const report = {
  name: 'clip.mp4',
  bytes: 4,
  container: 'mp4',
  durationUs: 8_040_000,
  width: 1280,
  height: 720,
  loudness: { integratedLufs: -14.1, truePeakDbtp: -1.3, gainDb: 3.2 },
  maxSize: { bytes: 10_000_000, met: true },
  settings: {
    width: 1280,
    height: 720,
    fps: 30,
    codec: 'h264',
    quality: 'recommended',
    audioOnly: false,
    format: 'video',
    audioContainer: 'm4a',
    loudness: 'streaming',
  },
  sidecars: [
    {
      name: 'clip.srt',
      mime: 'application/x-subrip',
      text: '1\n00:00:01,000 --> 00:00:02,000\nHola\n',
    },
    { name: 'clip.vtt', mime: 'text/vtt', text: 'WEBVTT\n' },
  ],
}

describe('export_video', () => {
  it('forwards the format options and reports the measured result', async () => {
    const { directory, editor, tool } = await setup()
    const path = join(directory, 'clip.mp4')
    const result = tool.run(
      {
        outputPath: path,
        format: 'video',
        loudness: 'streaming',
        maxSizeMb: 10,
        subtitles: 'both',
      },
      {}
    )
    await waitForOutbound(editor, () => editor.sent.length > 0)
    const request = sent(editor, 0)
    expect(request.command).toBe('export.run')
    expect(request.params).toEqual({
      format: 'video',
      loudness: 'streaming',
      maxSizeMb: 10,
      subtitles: 'both',
    })
    editor.receive({
      type: 'stream.open',
      id: request.id,
      stream: 7,
      name: 'clip.mp4',
      mime: 'video/mp4',
      size: 4,
    })
    editor.receiveFrame(encodeFrame(7, new Uint8Array([1, 2, 3, 4])))
    await waitForOutbound(editor, () =>
      editor.sent.some((message) => JSON.parse(message).type === 'stream.ack')
    )
    editor.receive({ type: 'stream.end', stream: 7 })
    await new Promise((resolve) => setTimeout(resolve, 5))
    editor.receive({
      type: 'response',
      id: request.id,
      ok: true,
      result: report,
    })
    expect(await result).toEqual({
      path,
      bytes: 4,
      container: 'mp4',
      durationSeconds: 8.04,
      resolution: { width: 1280, height: 720 },
      loudness: report.loudness,
      maxSize: { megabytes: 10, met: true },
      settings: report.settings,
      subtitles: [join(directory, 'clip.srt'), join(directory, 'clip.vtt')],
    })
    expect(await readFile(path)).toEqual(Buffer.from([1, 2, 3, 4]))
    expect(await readFile(join(directory, 'clip.srt'), 'utf8')).toContain(
      'Hola'
    )
    expect(await readFile(join(directory, 'clip.vtt'), 'utf8')).toBe('WEBVTT\n')
  })

  it('refuses to replace a subtitle file before asking the editor to render', async () => {
    const { directory, editor, tool } = await setup()
    await writeFile(join(directory, 'clip.srt'), 'mine')
    await expect(
      tool.run(
        { outputPath: join(directory, 'clip.mp4'), subtitles: 'srt' },
        {}
      )
    ).rejects.toMatchObject({ code: 'file_exists' })
    expect(editor.sent).toEqual([])
    expect(await readFile(join(directory, 'clip.srt'), 'utf8')).toBe('mine')
  })

  it('notes when the extension does not fit the container', async () => {
    const { directory, editor, tool } = await setup()
    const path = join(directory, 'timeline.mp4')
    const result = tool.run({ outputPath: path, format: 'fcpxml' }, {})
    await waitForOutbound(editor, () => editor.sent.length > 0)
    const request = sent(editor, 0)
    editor.receive({
      type: 'stream.open',
      id: request.id,
      stream: 8,
      name: 'timeline.fcpxml',
      mime: 'application/xml',
      size: 1,
    })
    editor.receiveFrame(encodeFrame(8, new Uint8Array([60])))
    await waitForOutbound(editor, () =>
      editor.sent.some((message) => JSON.parse(message).type === 'stream.ack')
    )
    editor.receive({ type: 'stream.end', stream: 8 })
    await new Promise((resolve) => setTimeout(resolve, 5))
    editor.receive({
      type: 'response',
      id: request.id,
      ok: true,
      result: {
        ...report,
        name: 'timeline.fcpxml',
        container: 'fcpxml',
        bytes: 1,
        width: null,
        height: null,
        loudness: null,
        maxSize: null,
        sidecars: [],
      },
    })
    const done = await result
    expect(done).toMatchObject({
      container: 'fcpxml',
      note: 'The file extension does not match the fcpxml container.',
    })
    expect(done).not.toHaveProperty('resolution')
    await stat(path)
  })

  it('validates the new options', () => {
    const tool = createOutputTools(createSession(async () => 'url')).find(
      (entry) => entry.name === 'export_video'
    )
    if (!tool) throw new Error('Missing export tool')
    const decode = Schema.decodeUnknownSync(tool.input)
    expect(
      decode({ outputPath: 'a.gif', format: 'gif', gifWidth: 320, gifFps: 12 })
    ).toMatchObject({ format: 'gif' })
    expect(() => decode({ outputPath: 'a', format: 'avi' })).toThrow()
    expect(() => decode({ outputPath: 'a', loudness: 'loud' })).toThrow()
    expect(() => decode({ outputPath: 'a', maxSizeMb: 0 })).toThrow()
    expect(() => decode({ outputPath: 'a', subtitles: 'ass' })).toThrow()
    expect(() => decode({ outputPath: 'a', gifFps: 60 })).toThrow()
  })
})

it('rejects a leftover part before starting an overwrite', async () => {
  const { directory, editor, tool } = await setup()
  const outputPath = join(directory, 'clip.mp4')
  const part = outputPath + '.part'
  await writeFile(part, 'unfinished')
  await expect(
    tool.run({ outputPath, overwrite: true }, {})
  ).rejects.toMatchObject({ code: 'file_exists' })
  expect(editor.sent).toHaveLength(0)
  expect(await readFile(part, 'utf8')).toBe('unfinished')
})
