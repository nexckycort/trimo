import { afterEach, expect, test } from 'bun:test'
import { openAsBlob } from 'node:fs'
import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ARCHIVE_MANIFEST,
  ARCHIVE_PROJECT,
  PROJECT_VERSION,
  fromProjectArchive,
} from '@trimo/core'
import {
  entryStream,
  entryText,
  readZipEntries,
  writeZip,
} from '@trimo/core/project-zip'
import { createSession } from '../bridge/session.js'
import { createTools } from '../server.js'

const directories: string[] = []
const media = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9WQAAAAASUVORK5CYII=',
  'base64'
)
const fixture = (name: 'current' | 'v1') =>
  readFile(
    new URL(`../../fixtures/projects/${name}.json`, import.meta.url),
    'utf8'
  )

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((dir) => rm(dir, { recursive: true, force: true }))
  )
})

const setup = async (name: 'current' | 'v1' = 'current', archive = false) => {
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'trimo-headless-'))
  directories.push(dir)
  const source = await fixture(name)
  const path = join(dir, archive ? 'project.trimo' : 'project.json')
  if (archive) {
    const file = await open(path, 'w')
    try {
      await writeZip(
        async (position, bytes) => {
          await file.write(bytes, 0, bytes.length, position)
        },
        [
          {
            path: ARCHIVE_MANIFEST,
            blob: new Blob([
              JSON.stringify({
                format: 'trimo-project',
                formatVersion: 1,
                appVersion: 'test',
                createdAt: 0,
              }),
            ]),
          },
          { path: ARCHIVE_PROJECT, blob: new Blob([source]) },
          { path: 'media/still.png', blob: new Blob([media]) },
        ],
        new Date(0)
      )
    } finally {
      await file.close()
    }
  } else {
    await writeFile(path, source)
    await mkdir(join(dir, 'media'))
    await writeFile(join(dir, 'media/still.png'), media)
  }
  return { dir, path }
}

const toolClient = () => {
  const session = createSession(async () => {
    throw new Error('Unexpected pairing')
  }, 0)
  const tools = createTools(session, undefined)
  return (name: string, input: unknown = {}) =>
    tools.find((tool) => tool.name === name)!.run(input, {})
}
const edit = { op: 'update_clip', clipId: 'original-clip', volume: 0.5 }

test('applies atomic batches with revision checks and saves after undo and redo', async () => {
  const project = await setup()
  const call = toolClient()
  expect(await call('open_project_file', { path: project.path })).toMatchObject(
    { revision: 1, format: 'json' }
  )
  await expect(
    call('apply_edits', {
      edits: [
        edit,
        {
          op: 'update_clip',
          clipId: 'original-clip',
          outUs: 10_000,
          inUs: 20_000,
        },
      ],
      ifRevision: 1,
    })
  ).rejects.toMatchObject({ code: 'invalid' })
  expect(await call('get_state')).toMatchObject({
    revision: 1,
    canUndo: false,
    project: { clips: [{ volume: 1 }] },
  })
  expect(
    await call('apply_edits', { edits: [edit], ifRevision: 1 })
  ).toMatchObject({ revision: 2 })
  await expect(
    call('apply_edits', { edits: [edit], ifRevision: 1 })
  ).rejects.toMatchObject({ code: 'stale_state' })
  expect(await call('undo')).toMatchObject({
    applied: 1,
    revision: 3,
    canUndo: false,
    canRedo: true,
  })
  expect(await call('get_state')).toMatchObject({
    dirty: false,
    project: { clips: [{ volume: 1 }] },
  })
  expect(await call('redo')).toMatchObject({
    applied: 1,
    revision: 4,
    canUndo: true,
    canRedo: false,
  })
  expect(await readFile(project.path, 'utf8')).toBe(await fixture('current'))
  expect(await call('save_project_file', { ifRevision: 4 })).toMatchObject({
    saved: true,
    revision: 4,
  })
  const reopened = toolClient()
  await reopened('open_project_file', { path: project.path })
  expect(await reopened('get_state', { detail: 'full' })).toMatchObject({
    canUndo: false,
    canRedo: false,
    projectFile: { clips: [{ id: 'original-clip', volume: 0.5 }] },
  })
})

test('backs up a legacy JSON project before replacing it with the migrated version', async () => {
  const project = await setup('v1')
  const call = toolClient()
  expect(await call('open_project_file', { path: project.path })).toMatchObject(
    { migratedFrom: 1 }
  )
  expect(await readFile(project.path, 'utf8')).toBe(await fixture('v1'))
  expect(await readdir(project.dir)).not.toContain('project.json.v1.backup')
  expect(await call('save_project_file')).toMatchObject({
    saved: true,
    backupPath: `${project.path}.v1.backup`,
  })
  expect(await readFile(`${project.path}.v1.backup`, 'utf8')).toBe(
    await fixture('v1')
  )
  expect(JSON.parse(await readFile(project.path, 'utf8'))).toMatchObject({
    version: PROJECT_VERSION,
    clips: [{ speed: 1, volume: 1 }],
  })
})

test('rewrites only the project contents in a migrated archive and keeps a byte-for-byte backup', async () => {
  const project = await setup('v1', true)
  const original = await readFile(project.path)
  const call = toolClient()
  expect(await call('open_project_file', { path: project.path })).toMatchObject(
    { format: 'archive', migratedFrom: 1 }
  )
  expect(
    await call('set_timeline', {
      timeline: {
        clips: [
          { id: 'replacement', media: { assetId: 'still' }, outUs: 1_000_000 },
        ],
      },
      ifRevision: 1,
    })
  ).toMatchObject({ revision: 2, durationUs: 1_000_000 })
  expect(await call('validate_project')).toMatchObject({
    valid: true,
    issues: [],
  })
  await call('save_project_file')
  expect(await readFile(`${project.path}.v1.backup`)).toEqual(original)

  const blob = await openAsBlob(project.path)
  const entries = await readZipEntries(blob)
  const manifest = entries.find((entry) => entry.name === ARCHIVE_MANIFEST)!
  const model = entries.find((entry) => entry.name === ARCHIVE_PROJECT)!
  const image = entries.find((entry) => entry.name === 'media/still.png')!
  expect(
    Buffer.from(
      await new Response(await entryStream(blob, image)).arrayBuffer()
    )
  ).toEqual(media)
  expect(
    fromProjectArchive({
      manifest: await entryText(blob, manifest),
      project: await entryText(blob, model),
      files: entries.map((entry) => entry.name),
      mediaDirUri: 'media',
      lutDirUri: 'luts',
      fontDirUri: 'fonts',
      isTaken: () => false,
      newId: () => '',
      now: 1,
    })
  ).toMatchObject({
    _tag: 'Ok',
    project: {
      version: PROJECT_VERSION,
      clips: [{ id: 'replacement', outUs: 1_000_000 }],
    },
  })
  await call('undo')
  await call('save_project_file')
  const reopened = toolClient()
  await reopened('open_project_file', { path: project.path })
  expect(await reopened('get_state')).toMatchObject({
    project: { clips: [{ id: 'original-clip' }] },
  })
})

test('refuses newer projects and files changed after opening', async () => {
  const project = await setup()
  const call = toolClient()
  await call('open_project_file', { path: project.path })
  await call('apply_edits', { edits: [edit] })
  const newer = JSON.stringify({ version: PROJECT_VERSION + 1 })
  await writeFile(project.path, newer)
  await expect(call('save_project_file')).rejects.toMatchObject({
    code: 'stale_state',
  })
  await expect(
    toolClient()('open_project_file', { path: project.path })
  ).rejects.toMatchObject({
    code: 'open_failed',
    message: expect.stringContaining('requires a newer Trimo version'),
  })
  expect(await readFile(project.path, 'utf8')).toBe(newer)
})

test('persists model-only checkpoints, compares revisions and restores in one undo step', async () => {
  const project = await setup()
  const first = toolClient()
  await first('open_project_file', { path: project.path })
  expect(await first('save_checkpoint', { name: 'before' })).toMatchObject({
    name: 'before',
    revision: 1,
  })
  await first('apply_edits', { edits: [edit] })
  await first('save_checkpoint', { name: 'after' })
  const next = toolClient()
  await next('open_project_file', { path: project.path })
  expect(await next('list_checkpoints')).toMatchObject({
    checkpoints: [{ name: 'after' }, { name: 'before' }],
  })
  expect(
    await next('compare_revisions', { before: 'before', after: 'after' })
  ).toMatchObject({
    diff: {
      groups: expect.arrayContaining([
        {
          group: 'clips',
          added: [],
          removed: [],
          changed: ['original-clip'],
          orderChanged: false,
        },
      ]),
    },
  })
  await expect(
    next('restore_checkpoint', { name: 'after', ifRevision: 2 })
  ).rejects.toMatchObject({ code: 'stale_state' })
  expect(
    await next('restore_checkpoint', { name: 'after', ifRevision: 1 })
  ).toMatchObject({ revision: 2 })
  expect(await next('get_state')).toMatchObject({
    project: { clips: [{ volume: 0.5 }] },
  })
  expect(await next('undo')).toMatchObject({ applied: 1 })
  expect(await next('delete_checkpoint', { name: 'before' })).toMatchObject({
    deleted: true,
  })
  expect(await next('get_state')).toMatchObject({
    project: { clips: [{ volume: 1 }] },
  })
})

test('rejects editor-only requests before pairing, opening uploads or creating outputs', async () => {
  const project = await setup()
  const call = toolClient()
  await call('open_project_file', { path: project.path })
  const requests = [
    ['preview_frame', {}],
    ['inspect_motion', { startUs: 0, endUs: 1 }],
    ['contact_sheet', { startUs: 0, endUs: 1 }],
    ['inspect_audio', { startUs: 0, endUs: 1 }],
    [
      'export_video',
      { outputPath: join(project.dir, 'missing', 'output.mp4') },
    ],
    [
      'apply_edits',
      { edits: [{ op: 'add_clip', media: { path: 'missing.mp4' } }] },
    ],
  ] as const
  const errors = await Promise.all(
    requests.map(([name, input]) =>
      call(name, input).then(
        () => undefined,
        (error: unknown) => error
      )
    )
  )
  errors.forEach((error) =>
    expect(error).toMatchObject({
      code: 'requires_editor',
      hint: expect.stringContaining('connect'),
    })
  )
})
