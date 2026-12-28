import { beforeEach, expect, spyOn, test } from 'bun:test'
import { createProject, encodeProject } from '@trimo/core'
import {
  deleteCheckpoint,
  listCheckpointMetadata,
  loadCheckpoint,
  readCheckpoint,
  saveCheckpoint,
} from './project-checkpoints'

const notFound = () => new DOMException('Missing', 'NotFoundError')

const memoryDirectory = (): FileSystemDirectoryHandle => {
  const files = new Map<string, string>()
  const directories = new Map<string, FileSystemDirectoryHandle>()
  const fileHandle = (name: string) => ({
    kind: 'file',
    name,
    getFile: async () => new File([files.get(name) ?? ''], name),
    createWritable: async () => {
      const chunks: BlobPart[] = []
      return new WritableStream<BlobPart>({
        write: (chunk) => {
          chunks.push(chunk)
        },
        close: async () => {
          files.set(name, await new Blob(chunks).text())
        },
      })
    },
  })
  return Object.assign(Object.create(null), {
    getDirectoryHandle: async (name: string) => {
      const existing = directories.get(name) ?? memoryDirectory()
      directories.set(name, existing)
      return existing
    },
    getFileHandle: async (name: string, options?: { create?: boolean }) => {
      if (!files.has(name) && !options?.create) throw notFound()
      if (!files.has(name)) files.set(name, '')
      return fileHandle(name)
    },
    removeEntry: async (name: string) => {
      if (!files.delete(name)) throw notFound()
    },
    values: async function* () {
      yield* [...files.keys()].map(fileHandle)
    },
  })
}

beforeEach(() => {
  const root = memoryDirectory()
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      storage: { getDirectory: async () => root },
      locks: {
        request: (
          _name: string,
          _options: unknown,
          run: () => Promise<unknown>
        ) => run(),
      },
    },
  })
})

const project = createProject({ id: 'one', name: 'Example', now: 100 })
const signal = new AbortController().signal

test('validates checkpoint content and rejects snapshots from another project', () => {
  const stored = JSON.stringify({
    name: 'Cut one',
    savedAt: 200,
    revision: 3,
    snapshot: encodeProject(project),
  })
  expect(readCheckpoint('one', stored)).toEqual({
    name: 'Cut one',
    savedAt: 200,
    revision: 3,
    project,
  })
  expect(readCheckpoint('two', stored)).toBeNull()
  expect(readCheckpoint('one', '{}')).toBeNull()
  expect(readCheckpoint('one', '{')).toBeNull()
  expect(
    readCheckpoint('one', stored.replace('"snapshot":', '"futureSnapshot":'))
  ).toBeNull()
})

test('deleting a checkpoint frees its name and a slot', async () => {
  await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      saveCheckpoint(project, `Cut ${index}`, index, signal)
    )
  )
  expect(await saveCheckpoint(project, 'Cut 20', 20, signal)).toEqual({
    outcome: 'limit',
  })
  expect(await saveCheckpoint(project, 'Cut 3', 20, signal)).toEqual({
    outcome: 'duplicate',
  })
  expect(await deleteCheckpoint('one', 'Cut 3', signal)).toBe(true)
  expect(await deleteCheckpoint('one', 'Cut 3', signal)).toBe(false)
  expect(await saveCheckpoint(project, 'Cut 3', 21, signal)).toMatchObject({
    outcome: 'saved',
    revision: 21,
  })
  expect(await listCheckpointMetadata('one')).toHaveLength(20)
})

test('lists checkpoints without decoding their projects', async () => {
  await saveCheckpoint(project, 'Cut one', 3, signal)
  const core = await import('@trimo/core')
  const decode = spyOn(core, 'decodeProject')
  try {
    expect(await listCheckpointMetadata('one')).toEqual([
      { name: 'Cut one', revision: 3, savedAt: expect.any(Number) },
    ])
    expect(decode).not.toHaveBeenCalled()
  } finally {
    decode.mockRestore()
  }
})

test('a snapshot saved without its metadata takes no name or slot', async () => {
  await saveCheckpoint(project, 'Cut one', 3, signal)
  const { listFiles, removeFile } = await import('@/storage/opfs')
  const metadata = (await listFiles('projects')).find((file) =>
    file.name.endsWith('.meta')
  )
  if (!metadata) throw new Error('Missing checkpoint metadata')
  await removeFile(`projects/${metadata.name}`)
  expect(await listCheckpointMetadata('one')).toEqual([])
  expect(await loadCheckpoint('one', 'Cut one')).toBeNull()
  expect(await deleteCheckpoint('one', 'Cut one', signal)).toBe(false)
  await saveCheckpoint(project, 'Cut one', 3, signal)
  await removeFile(`projects/${metadata.name}`)
  await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      saveCheckpoint(project, `Cut ${index}`, index, signal)
    )
  )
  expect(await saveCheckpoint(project, 'Cut one', 4, signal)).toEqual({
    outcome: 'limit',
  })
  expect(await deleteCheckpoint('one', 'Cut 0', signal)).toBe(true)
  expect(await saveCheckpoint(project, 'Cut one', 4, signal)).toMatchObject({
    outcome: 'saved',
  })
  expect(await listCheckpointMetadata('one')).toHaveLength(20)
})

test('rejects publishing a checkpoint after cleanup removes its original', async () => {
  const { withMediaReferences } = await import('@/storage/media-references')
  const { removeFile, writeText } = await import('@/storage/opfs')
  const uri = 'media/source.mp4'
  const snapshot = {
    ...project,
    assets: {
      source: {
        id: 'source',
        uri,
        kind: 'image' as const,
        durationUs: 1,
        width: 1,
        height: 1,
      },
    },
  }
  await writeText(uri, 'original')
  await withMediaReferences(() => removeFile(uri))
  await expect(
    saveCheckpoint(snapshot, 'After cleanup', 1, signal)
  ).rejects.toThrow('Media was removed before it could be saved')
  expect(await listCheckpointMetadata(project.id)).toEqual([])
})
