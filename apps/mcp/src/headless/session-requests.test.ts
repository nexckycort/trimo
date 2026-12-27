import { afterEach, expect, test } from 'bun:test'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSession } from '../bridge/session.js'
import { createTools } from '../server.js'
import { normalizeTimes } from '../tools/readable-time.js'
import { createFileSession } from './session.js'

const directories: string[] = []

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((dir) => rm(dir, { recursive: true, force: true }))
  )
})

const openFixture = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trimo-headless-requests-'))
  directories.push(dir)
  const path = join(dir, 'project.json')
  await copyFile(
    fileURLToPath(
      new URL('../../fixtures/projects/current.json', import.meta.url)
    ),
    path
  )
  const files = createFileSession()
  const tools = createTools(
    createSession(async () => {
      throw new Error('Unexpected pairing')
    }, 0),
    undefined,
    true,
    files
  )
  const timeline = {
    call: (command: string, request: unknown) =>
      files.active!.call(command, request),
  }
  const call = async (name: string, input: Record<string, unknown> = {}) =>
    tools
      .find((tool) => tool.name === name)!
      .run(
        await normalizeTimes(input, timeline, new AbortController().signal),
        {}
      )
  await call('open_project_file', { path })
  return call
}

const clipEdit = (volume: number) => ({
  op: 'update_clip',
  clipId: 'original-clip',
  volume,
})

test('previews a batch without touching the project, revision or history', async () => {
  const call = await openFixture()
  expect(
    await call('apply_edits', { edits: [clipEdit(0.5)], dryRun: true })
  ).toMatchObject({
    dryRun: true,
    revision: 1,
    changed: true,
    durationUs: 3_000_000,
    unchanged: [],
    changes: {
      groups: [{ group: 'clips', changed: ['original-clip'] }],
      shiftedClips: [],
      addedAssets: [],
      removedAssets: [],
    },
  })
  expect(await call('get_state', { detail: 'full' })).toMatchObject({
    revision: 1,
    dirty: false,
    canUndo: false,
    projectFile: { clips: [{ volume: 1 }] },
  })
})

test('previews a split with the clip ids it creates and the clips it shifts', async () => {
  const call = await openFixture()
  expect(
    await call('apply_edits', {
      edits: [{ op: 'split_clip', atUs: '1s', newClipId: 'tail' }],
      dryRun: true,
    })
  ).toMatchObject({
    revision: 1,
    changes: {
      groups: [{ group: 'clips', added: ['tail'] }],
      shiftedClips: ['original-clip'],
    },
  })
})

test('warns about operations that change nothing and keeps the revision', async () => {
  const call = await openFixture()
  expect(
    await call('apply_edits', { edits: [clipEdit(1)], dryRun: true })
  ).toMatchObject({
    revision: 1,
    changed: false,
    unchanged: [0],
    changes: { groups: [] },
  })
})

test('rejects a previewed batch the same way as a committed one', async () => {
  const call = await openFixture()
  await expect(
    call('apply_edits', {
      edits: [{ ...clipEdit(0.5), clipId: 'missing' }],
      dryRun: true,
    })
  ).rejects.toMatchObject({ code: 'not_found' })
})

test('resolves time strings against the loaded project in edits', async () => {
  const call = await openFixture()
  await call('apply_edits', {
    edits: [{ op: 'set_markers', add: ['0.5s'] }],
  })
  expect(
    await call('apply_edits', {
      edits: [{ op: 'split_clip', atUs: 'beat:1', newClipId: 'beat-tail' }],
      dryRun: true,
    })
  ).toMatchObject({
    changes: { groups: [{ group: 'clips', added: ['beat-tail'] }] },
  })
  await call('apply_edits', {
    edits: [{ op: 'split_clip', atUs: '30f', newClipId: 'frame-tail' }],
  })
  expect(await call('get_state', { detail: 'full' })).toMatchObject({
    projectFile: {
      markers: [{ timeUs: 500_000 }],
      clips: [
        { id: 'original-clip', inUs: 0, outUs: 1_000_000 },
        { id: 'frame-tail', inUs: 1_000_000, outUs: 3_000_000 },
      ],
    },
  })
})

test('resolves cut, end and playhead references', async () => {
  const call = await openFixture()
  await call('apply_edits', {
    edits: [{ op: 'split_clip', clipId: 'original-clip', atUs: '1s' }],
  })
  await call('apply_edits', {
    edits: [{ op: 'set_markers', add: ['cut:1', 'end-1s', 'playhead+0.5s'] }],
  })
  expect(await call('get_state', { detail: 'full' })).toMatchObject({
    projectFile: {
      markers: [
        { timeUs: 500_000 },
        { timeUs: 1_000_000 },
        { timeUs: 2_000_000 },
      ],
    },
  })
})

test('keeps the revision guard when an edit uses time strings', async () => {
  const call = await openFixture()
  await call('apply_edits', { edits: [clipEdit(0.5)] })
  await expect(
    call('apply_edits', {
      edits: [{ op: 'split_clip', atUs: 'end' }],
      ifRevision: 1,
    })
  ).rejects.toMatchObject({ code: 'stale_state' })
})

test('rejects time strings that cannot be resolved', async () => {
  const call = await openFixture()
  await expect(
    call('apply_edits', {
      edits: [{ op: 'split_clip', atUs: 'beat:3' }],
    })
  ).rejects.toMatchObject({ code: 'bad_request' })
  await expect(
    call('apply_edits', {
      edits: [{ op: 'split_clip', atUs: 'cut:9' }],
    })
  ).rejects.toMatchObject({ code: 'bad_request' })
  expect(await call('get_state')).toMatchObject({ revision: 1, dirty: false })
})

test('replaces a timeline from time strings', async () => {
  const call = await openFixture()
  expect(
    await call('set_timeline', {
      timeline: {
        clips: [
          { id: 'replacement', media: { assetId: 'still' }, outUs: '30f' },
        ],
      },
    })
  ).toMatchObject({ revision: 2, durationUs: 1_000_000 })
})

test('serves the schema and rejects media analysis while a file is open', async () => {
  const call = await openFixture()
  expect(await call('get_schema', { op: 'split_clip' })).toMatchObject({
    editOperation: { properties: { op: { enum: ['split_clip'] } } },
  })
  await expect(call('analyze_media', {})).rejects.toMatchObject({
    code: 'requires_editor',
  })
})

test('serves the schema before any project or editor is available', async () => {
  const tools = createTools(
    createSession(async () => {
      throw new Error('Unexpected pairing')
    }, 0),
    undefined
  )
  expect(
    await tools.find((tool) => tool.name === 'get_schema')!.run({}, {})
  ).toMatchObject({ filters: expect.any(Array) })
})
