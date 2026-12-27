import { expect, test } from 'bun:test'
import {
  ARCHIVE_FORMAT_VERSION,
  PROJECT_VERSION,
  createProject,
  decodeArchiveReply,
  decodeIncomingReply,
  decodeIncomingStatus,
  decodeTagsReply,
  decodeTransferInfo,
  decodeUploadReply,
  toProjectArchive,
  type TransferManifest,
} from '@trimo/core'
import { Option } from 'effect'
import type { ImportResult } from '../import-project'
import {
  createTransferHost,
  transferId,
  type TransferHostDependencies,
  type TransferHostEvent,
} from './transfer-host'

const manifest = (
  overrides: Partial<TransferManifest> = {}
): TransferManifest => ({
  protocol: 1,
  name: 'Draft',
  projectVersion: PROJECT_VERSION,
  archive: {
    format: 'trimo-project',
    formatVersion: ARCHIVE_FORMAT_VERSION,
    appVersion: '1.0.0',
    createdAt: 123,
  },
  files: [
    { path: 'project.json', bytes: 12, kind: 'project' },
    { path: 'media/asset.mp4', bytes: 20, kind: 'video' },
  ],
  ...overrides,
})

const makeOffer = () => {
  const project = createProject({ id: 'project-1', name: 'Draft', now: 1 })
  return {
    name: project.name,
    project,
    archive: toProjectArchive(project, { appVersion: '1.0.0', now: 123 }),
    bytes: 0,
  }
}

const fakeDeps = (overrides: Partial<TransferHostDependencies> = {}) => {
  const files = new Map<string, number>()
  const library = new Map<string, string>()
  const accepts: { key: string; uri: string; bytes: number }[] = []
  const serves: {
    key: string
    uri: string
    contentType: string
    name: string | null
  }[] = []
  const deleted: string[] = []
  const removed: string[] = []
  const events: TransferHostEvent[] = []
  const texts = new Map<string, string>()
  let decoderReads = 0
  const deps: TransferHostDependencies = {
    info: () => ({ platform: 'ios', appVersion: '1.0.0' }),
    videoDecoders: async () => {
      decoderReads += 1
      return [{ codec: 'avc', maxWidth: 3840, maxHeight: 2160 }]
    },
    freeBytes: () => 1_000_000_000,
    fileSize: (uri) => files.get(uri) ?? 0,
    storedTag: async (uri) => library.get(uri) ?? null,
    isInLibrary: async (file) => library.get(file.path) === file.tag,
    deleteFile: (uri) => {
      deleted.push(uri)
      files.delete(uri)
    },
    writeText: async (uri, text) => {
      texts.set(uri, text)
      files.set(uri, new TextEncoder().encode(text).byteLength)
    },
    stagingUri: (id, path) => `cache/${id}/${path}`,
    removeStaging: async (id) => {
      for (const path of files.keys())
        if (path.startsWith(`cache/${id}/`)) files.delete(path)
    },
    serveFile: (key, uri, contentType, name) =>
      serves.push({ key, uri, contentType, name }),
    acceptFile: (key, uri, bytes) => accepts.push({ key, uri, bytes }),
    removeFiles: (prefix) => removed.push(prefix),
    prepareShare: async () => makeOffer(),
    packArchive: async () => 'cache/archive.trimo',
    importStaged: async () => ({ _tag: 'Failed' }),
    importArchive: async () => ({ _tag: 'Failed' }),
    ...overrides,
    onEvent: (event) => {
      events.push(event)
      overrides.onEvent?.(event)
    },
  }
  return {
    deps,
    files,
    library,
    accepts,
    serves,
    deleted,
    removed,
    events,
    texts,
    get decoderReads() {
      return decoderReads
    },
  }
}

const request = async <T>(
  host: ReturnType<typeof createTransferHost>,
  name: string,
  body: unknown,
  decode: (input: unknown) => Option.Option<T>
) => {
  const response = await host.handle(name, JSON.stringify(body))
  const parsed: unknown = JSON.parse(response.body)
  const decoded = decode(parsed)
  if (Option.isNone(decoded)) throw new Error('Unexpected RPC reply')
  return decoded.value
}

test('info reports protocol metadata with and without an offered project', async () => {
  const fake = fakeDeps()
  const host = createTransferHost(fake.deps)
  const empty = await request(host, 'info', {}, decodeTransferInfo)
  expect(empty.offer).toBeNull()
  expect(empty.appVersion).toBe('1.0.0')
  expect(fake.decoderReads).toBe(1)
  const offer = await host.prepareOffer('project-1')
  const offered = await request(host, 'info', {}, decodeTransferInfo)
  expect(offered.offer).toEqual(offer)
  const uri = 'cache/offer-project-1/project.json'
  expect(fake.texts.get(uri)).toBe(makeOffer().archive.project)
  expect(fake.serves).toContainEqual({
    key: 'offer/project.json',
    uri,
    contentType: 'application/json',
    name: null,
  })
  expect(fake.events).toContainEqual({ _tag: 'Contacted' })
})

test('incoming accepts files and resumes their staged byte lengths', async () => {
  const fake = fakeDeps()
  const input = manifest()
  const id = transferId(input)
  fake.files.set(fake.deps.stagingUri(id, 'project.json'), 7)
  const host = createTransferHost(fake.deps)
  const accepted = await request(host, 'incoming', input, decodeIncomingReply)
  expect(accepted).toEqual({
    _tag: 'Accepted',
    id,
    received: { 'project.json': 7, 'media/asset.mp4': 0 },
  })
  expect(fake.accepts).toHaveLength(2)
  expect(fake.accepts[0]).toEqual({
    key: `incoming/${id}/project.json`,
    uri: `cache/${id}/project.json`,
    bytes: 12,
  })
})

test('incoming deletes staged files longer than their declaration', async () => {
  const fake = fakeDeps()
  const input = manifest()
  const id = transferId(input)
  const uri = fake.deps.stagingUri(id, 'project.json')
  fake.files.set(uri, 13)
  const host = createTransferHost(fake.deps)
  const accepted = await request(host, 'incoming', input, decodeIncomingReply)
  if (accepted._tag !== 'Accepted') throw new Error('Incoming was not accepted')
  expect(accepted.received['project.json']).toBe(0)
  expect(fake.deleted).toEqual([uri])
})

test('incoming reports insufficient space and newer project versions', async () => {
  const noSpace = fakeDeps({ freeBytes: () => 1 })
  const spaceHost = createTransferHost(noSpace.deps)
  expect(
    await request(spaceHost, 'incoming', manifest(), decodeIncomingReply)
  ).toEqual({ _tag: 'NoSpace', freeBytes: 1 })
  const newer = createTransferHost(fakeDeps().deps)
  expect(
    await request(
      newer,
      'incoming',
      manifest({ projectVersion: PROJECT_VERSION + 1 }),
      decodeIncomingReply
    )
  ).toEqual({ _tag: 'FromNewerVersion' })
  expect(
    await request(
      newer,
      'incoming',
      manifest({
        archive: {
          ...manifest().archive,
          formatVersion: ARCHIVE_FORMAT_VERSION + 1,
        },
      }),
      decodeIncomingReply
    )
  ).toEqual({ _tag: 'FromNewerVersion' })
})

test('a different incoming project is busy while one is importing', async () => {
  let resolveImport: ((result: ImportResult) => void) | undefined
  const importStaged = () =>
    new Promise<ImportResult>((resolve) => {
      resolveImport = resolve
    })
  const fake = fakeDeps({ importStaged })
  const host = createTransferHost(fake.deps)
  const first = manifest()
  const firstId = transferId(first)
  fake.files.set(fake.deps.stagingUri(firstId, 'project.json'), 12)
  fake.files.set(fake.deps.stagingUri(firstId, 'media/asset.mp4'), 20)
  await request(host, 'incoming', first, decodeIncomingReply)
  expect(
    await request(host, 'commit', { id: firstId }, decodeIncomingStatus)
  ).toEqual({ _tag: 'Importing' })
  const next = manifest({ name: 'Other' })
  expect(await request(host, 'incoming', next, decodeIncomingReply)).toEqual({
    _tag: 'Busy',
  })
  resolveImport?.({ _tag: 'Ok', id: 'imported-id' })
})

test('commit waits for every staged file and unknown status is failed', async () => {
  const fake = fakeDeps()
  const host = createTransferHost(fake.deps)
  const input = manifest()
  await request(host, 'incoming', input, decodeIncomingReply)
  const id = transferId(input)
  expect(await request(host, 'commit', { id }, decodeIncomingStatus)).toEqual({
    _tag: 'Receiving',
    received: { 'project.json': 0, 'media/asset.mp4': 0 },
  })
  expect(
    await request(host, 'status', { id: 'missing' }, decodeIncomingStatus)
  ).toEqual({ _tag: 'Done', result: 'Failed' })
})

test('commit moves through importing and done for each import result', async () => {
  const results: ImportResult[] = [
    { _tag: 'Ok', id: 'project-id' },
    { _tag: 'Corrupt' },
    { _tag: 'NotAProject' },
    { _tag: 'FromNewerVersion' },
    { _tag: 'NoSpace' },
    { _tag: 'Cancelled' },
    { _tag: 'Failed' },
  ]
  await Promise.all(
    results.map(async (result) => {
      let resolveImport: ((result: ImportResult) => void) | undefined
      let markDone: (() => void) | undefined
      const done = new Promise<void>((resolve) => {
        markDone = resolve
      })
      const fake = fakeDeps({
        importStaged: () =>
          new Promise<ImportResult>((resolve) => {
            resolveImport = resolve
          }),
        onEvent: (event) => {
          if (event._tag === 'Done') markDone?.()
        },
      })
      const input = manifest({ name: `Project ${result._tag}` })
      const host = createTransferHost(fake.deps)
      const id = transferId(input)
      fake.files.set(fake.deps.stagingUri(id, 'project.json'), 12)
      fake.files.set(fake.deps.stagingUri(id, 'media/asset.mp4'), 20)
      await request(host, 'incoming', input, decodeIncomingReply)
      expect(
        await request(host, 'commit', { id }, decodeIncomingStatus)
      ).toEqual({ _tag: 'Importing' })
      expect(
        await request(host, 'status', { id }, decodeIncomingStatus)
      ).toEqual({ _tag: 'Importing' })
      resolveImport?.(result)
      await done
      const expected =
        result._tag === 'NotAProject'
          ? 'Corrupt'
          : result._tag === 'Cancelled'
            ? 'Failed'
            : result._tag
      expect(
        await request(host, 'status', { id }, decodeIncomingStatus)
      ).toEqual({ _tag: 'Done', result: expected })
      const retry = await request(host, 'incoming', input, decodeIncomingReply)
      expect(retry).toMatchObject({
        _tag: 'Accepted',
        received: {
          'project.json': result._tag === 'Ok' ? 12 : 0,
          'media/asset.mp4': result._tag === 'Ok' ? 20 : 0,
        },
      })
      expect(fake.removed).toContain(`incoming/${id}/`)
      if (result._tag === 'Ok')
        expect(fake.events).toContainEqual({
          _tag: 'Done',
          id,
          result: 'Ok',
          projectId: 'project-id',
        })
    })
  )
})

test('the fallback upload path registers, resumes, and imports one archive', async () => {
  let importedUri = ''
  const fake = fakeDeps({
    importArchive: async (uri) => {
      importedUri = uri
      return { _tag: 'Ok', id: 'project-id' }
    },
  })
  const host = createTransferHost(fake.deps)
  const accepted = await request(
    host,
    'upload',
    { name: 'Family Movie.trimo', bytes: 10 },
    decodeUploadReply
  )
  if (accepted._tag !== 'Accepted') throw new Error('Upload was not accepted')
  const uri = fake.deps.stagingUri(accepted.id, 'Family-Movie.trimo')
  expect(accepted.key).toBe(`upload/${accepted.id}.trimo`)
  expect(fake.accepts).toContainEqual({ key: accepted.key, uri, bytes: 10 })
  fake.files.set(uri, 10)
  expect(
    await request(host, 'commit', { id: accepted.id }, decodeIncomingStatus)
  ).toEqual({ _tag: 'Importing' })
  await Promise.resolve()
  await Promise.resolve()
  expect(importedUri).toBe(uri)
})

test('archive replies with none, packing, ready, and failed states', async () => {
  let finishPacking: ((uri: string) => void) | undefined
  const fake = fakeDeps({
    packArchive: () =>
      new Promise<string>((resolve) => {
        finishPacking = resolve
      }),
  })
  const host = createTransferHost(fake.deps)
  expect(await request(host, 'archive', {}, decodeArchiveReply)).toEqual({
    _tag: 'None',
  })
  await host.prepareOffer('project-1')
  expect(await request(host, 'archive', {}, decodeArchiveReply)).toEqual({
    _tag: 'Packing',
    progress: 0,
  })
  fake.files.set('cache/archive.trimo', 500)
  finishPacking?.('cache/archive.trimo')
  await Promise.resolve()
  expect(await request(host, 'archive', {}, decodeArchiveReply)).toEqual({
    _tag: 'Ready',
    key: 'archive/Draft.trimo',
    bytes: 500,
  })
  expect(fake.serves).toContainEqual(
    expect.objectContaining({
      key: 'archive/Draft.trimo',
      name: 'Draft.trimo',
      uri: 'cache/archive.trimo',
    })
  )
  const failed = fakeDeps({
    packArchive: async () => {
      throw new Error('packing failed')
    },
  })
  const failedHost = createTransferHost(failed.deps)
  await failedHost.prepareOffer('project-1')
  await request(failedHost, 'archive', {}, decodeArchiveReply)
  await Promise.resolve()
  await Promise.resolve()
  expect(await request(failedHost, 'archive', {}, decodeArchiveReply)).toEqual({
    _tag: 'Failed',
  })
  expect(
    await request(failedHost, 'archive', {}, decodeArchiveReply)
  ).toMatchObject({ _tag: 'Packing' })
})

test('malformed JSON returns bad request and an unknown RPC returns not found', async () => {
  const host = createTransferHost(fakeDeps().deps)
  expect(await host.handle('info', '{')).toEqual({
    status: 400,
    body: '{"error":"bad_request"}',
  })
  expect(await host.handle('unknown', '{')).toEqual({
    status: 404,
    body: '{"error":"not_found"}',
  })
})

test('transfer IDs stay stable for the same manifest', () => {
  expect(transferId(manifest())).toBe(transferId(manifest()))
  expect(transferId(manifest())).not.toBe(
    transferId(manifest({ name: 'Other' }))
  )
})

test('a failed archive upload can be attempted again with the same name and size', async () => {
  const done = Promise.withResolvers<void>()
  const fake = fakeDeps({
    onEvent: (event) => {
      if (event._tag === 'Done') done.resolve()
    },
  })
  const host = createTransferHost(fake.deps)
  const input = { name: 'Draft.trimo', bytes: 12 }
  const reply = await request(host, 'upload', input, decodeUploadReply)
  if (reply._tag !== 'Accepted') throw new Error('Rejected')
  fake.files.set(fake.deps.stagingUri(reply.id, input.name), 12)
  await request(host, 'commit', { id: reply.id }, decodeIncomingStatus)
  await done.promise
  await request(host, 'upload', input, decodeUploadReply)
  expect(
    await request(host, 'status', { id: reply.id }, decodeIncomingStatus)
  ).toEqual({ _tag: 'Receiving', received: { archive: 0 } })
  expect(fake.accepts).toHaveLength(2)
})

const TAG = '20-0123456789abcdef'

const tagged = () =>
  manifest({
    files: manifest().files.map((file) =>
      file.path === 'media/asset.mp4' ? { ...file, tag: TAG } : file
    ),
  })

test('library media counts as received and needs no space', async () => {
  const fake = fakeDeps({ freeBytes: () => 50 * 1024 * 1024 + 12 })
  fake.library.set('media/asset.mp4', TAG)
  const host = createTransferHost(fake.deps)
  const input = tagged()
  const id = transferId(input)
  expect(await request(host, 'incoming', input, decodeIncomingReply)).toEqual({
    _tag: 'Accepted',
    id,
    received: { 'project.json': 0, 'media/asset.mp4': 20 },
  })
  fake.files.set(fake.deps.stagingUri(id, 'project.json'), 12)
  expect(await request(host, 'commit', { id }, decodeIncomingStatus)).toEqual({
    _tag: 'Importing',
  })
})

test('library media of the same size with other content is asked for again', async () => {
  const fake = fakeDeps()
  fake.library.set('media/asset.mp4', '20-ffffffffffffffff')
  const host = createTransferHost(fake.deps)
  expect(
    await request(host, 'incoming', tagged(), decodeIncomingReply)
  ).toMatchObject({ received: { 'media/asset.mp4': 0 } })
})

test('an older PC that sends no content tag uploads everything', async () => {
  const fake = fakeDeps({ isInLibrary: async () => true })
  const host = createTransferHost(fake.deps)
  expect(
    await request(host, 'incoming', manifest(), decodeIncomingReply)
  ).toMatchObject({ received: { 'project.json': 0, 'media/asset.mp4': 0 } })
})

test('library media deleted before the commit is asked for again', async () => {
  const fake = fakeDeps()
  fake.library.set('media/asset.mp4', TAG)
  const host = createTransferHost(fake.deps)
  const input = tagged()
  const id = transferId(input)
  await request(host, 'incoming', input, decodeIncomingReply)
  fake.files.set(fake.deps.stagingUri(id, 'project.json'), 12)
  fake.library.clear()
  expect(await request(host, 'commit', { id }, decodeIncomingStatus)).toEqual({
    _tag: 'Receiving',
    received: { 'project.json': 12, 'media/asset.mp4': 0 },
  })
  expect(fake.accepts.map((accepted) => accepted.key)).toContain(
    `incoming/${id}/media/asset.mp4`
  )
  fake.files.set(fake.deps.stagingUri(id, 'media/asset.mp4'), 20)
  expect(await request(host, 'commit', { id }, decodeIncomingStatus)).toEqual({
    _tag: 'Importing',
  })
})

test('two commits at once import the project once', async () => {
  const imports: string[] = []
  const fake = fakeDeps({
    importStaged: async (id) => {
      imports.push(id)
      return { _tag: 'Ok', id: 'project-id' }
    },
  })
  const host = createTransferHost(fake.deps)
  const input = manifest()
  const id = transferId(input)
  await request(host, 'incoming', input, decodeIncomingReply)
  fake.files.set(fake.deps.stagingUri(id, 'project.json'), 12)
  fake.files.set(fake.deps.stagingUri(id, 'media/asset.mp4'), 20)
  await Promise.all([
    request(host, 'commit', { id }, decodeIncomingStatus),
    request(host, 'commit', { id }, decodeIncomingStatus),
  ])
  expect(imports).toEqual([id])
})

test('finish reports the offered project as received', async () => {
  const fake = fakeDeps()
  const host = createTransferHost(fake.deps)
  await host.handle('finish', '{}')
  expect(fake.events).toEqual([])
  await host.prepareOffer('project-1')
  expect(await host.handle('finish', '{}')).toEqual({ status: 200, body: '{}' })
  expect(fake.events.at(-1)).toEqual({ _tag: 'OfferReceived' })
})

test('tags identify only offered media that can be read', async () => {
  const media = ['a', 'b', 'c'].map((id) => ({
    path: `media/${id}.mp4`,
    uri: `library/${id}.mp4`,
  }))
  const fake = fakeDeps({
    storedTag: async (uri) => {
      if (uri === 'library/b.mp4') throw new Error('unreadable')
      return '20-0123456789abcdef'
    },
    prepareShare: async () => {
      const prepared = makeOffer()
      return { ...prepared, archive: { ...prepared.archive, media } }
    },
  })
  const host = createTransferHost(fake.deps)
  const paths = ['media/a.mp4', 'media/b.mp4', 'media/other.mp4']
  const ask = () => request(host, 'tags', { paths }, decodeTagsReply)
  expect(await ask()).toEqual({ tags: {} })
  await host.prepareOffer('project-1')
  expect(await ask()).toEqual({
    tags: { 'media/a.mp4': '20-0123456789abcdef' },
  })
  expect((await host.handle('tags', '{"paths":1}')).status).toBe(400)
})
