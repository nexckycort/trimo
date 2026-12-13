import { beforeEach, expect, spyOn, test } from 'bun:test'
import { createProject, encodeProject } from '@trimo/core'
import {
  listCheckpointMetadata,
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
