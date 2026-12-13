import { describe, expect, it, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import { createSession } from '../bridge/session.ts'
import {
  batchRequest,
  createEditTools,
  granularSummary,
  normalizeTimelinePaths,
} from './edit-tools.ts'

test('granular edit results omit the full editor state', () => {
  expect(
    granularSummary({
      revision: 2,
      durationUs: 1_000,
      created: [],
      unchanged: [],
      state: { project: { id: 'private' } },
    })
  ).toEqual({ revision: 2, durationUs: 1_000, created: [], unchanged: [] })
})

test('invalid batch input throws synchronously', () => {
  expect(() => batchRequest(null)).toThrow()
})

describe('timeline media paths', () => {
  it('normalizes paths on each media lane for timeline compilation', () => {
    const normalized = normalizeTimelinePaths({
      clips: [{ media: { path: '/tmp/clip.mp4' } }],
      overlays: [{ media: { path: '/tmp/overlay.png' } }],
      audio: [{ media: { path: '/tmp/music.wav' } }],
    })
    const clips = normalized.timeline.clips
    const overlays = normalized.timeline.overlays
    const audio = normalized.timeline.audio
    expect(clips).toMatchObject([{ media: { assetId: expect.any(String) } }])
    expect(overlays).toMatchObject([{ media: { assetId: expect.any(String) } }])
    expect(audio).toMatchObject([{ media: { assetId: expect.any(String) } }])
    expect([...normalized.paths.values()]).toEqual([
      '/tmp/clip.mp4',
      '/tmp/overlay.png',
      '/tmp/music.wav',
    ])
  })

  it('leaves ordinary asset references untouched', () => {
    const normalized = normalizeTimelinePaths({
      clips: [{ media: { assetId: 'asset-1' } }],
    })
    expect(normalized.timeline.clips).toEqual([
      { media: { assetId: 'asset-1' } },
    ])
    expect(normalized.paths.size).toBe(0)
  })
})

const olderEditor = () => {
  const editor = Object.assign(new EventEmitter(), {
    OPEN: 1,
    readyState: 1,
    sent: [] as unknown[],
    send: (message: unknown) => editor.sent.push(message),
  })
  const session = createSession(async () => 'url')
  session.attach(editor, ['state.get', 'edit.apply'])
  return { editor, tools: createEditTools(session) }
}
const run = (
  tools: ReturnType<typeof createEditTools>,
  name: string,
  input: unknown
) => {
  const tool = tools.find((item) => item.name === name)
  if (!tool) throw new Error(`Missing tool ${name}`)
  return tool.run(input, { signal: new AbortController().signal })
}

describe('dry runs against older editors', () => {
  it('refuses dryRun before opening local files or sending the batch', async () => {
    const { editor, tools } = olderEditor()
    await expect(
      run(tools, 'apply_edits', {
        edits: [{ op: 'add_clip', media: { path: '/missing/source.mp4' } }],
        dryRun: true,
      })
    ).rejects.toMatchObject({ code: 'unsupported_by_editor' })
    expect(editor.sent).toEqual([])
  })

  it('refuses a dry-run timeline before reading the project', async () => {
    const { editor, tools } = olderEditor()
    await expect(
      run(tools, 'set_timeline', { timeline: { clips: [] }, dryRun: true })
    ).rejects.toMatchObject({ code: 'unsupported_by_editor' })
    expect(editor.sent).toEqual([])
  })
})
