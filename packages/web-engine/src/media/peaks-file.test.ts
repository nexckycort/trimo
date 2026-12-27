import { afterAll, beforeEach, expect, test } from 'bun:test'
import { rejects } from 'node:assert/strict'
import { cachedPeaks, encodePeaks, peaksFileName } from './peaks-file.ts'

const source = { size: 4_800_044, lastModified: 1_766_800_000_123 }
const peaks = Float32Array.from({ length: 151 }, (_, i) =>
  Math.abs(Math.sin(i))
)
const name = peaksFileName('song')

const disk = {
  files: new Map<string, ArrayBuffer>(),
  fail: null as 'open' | 'write' | 'close' | null,
}

const failAt = (step: typeof disk.fail) => {
  if (disk.fail === step) throw new DOMException('Full', 'QuotaExceededError')
}

const directory = {
  getFileHandle: async (file: string, options?: { create?: boolean }) => {
    if (!disk.files.has(file) && !options?.create)
      throw new DOMException('Missing', 'NotFoundError')
    if (!disk.files.has(file)) disk.files.set(file, new ArrayBuffer(0))
    return {
      getFile: async () => new File([disk.files.get(file)!], file),
      createWritable: async () => {
        const written: ArrayBuffer[] = []
        return {
          write: async (bytes: ArrayBuffer) => {
            failAt('write')
            written.push(bytes)
          },
          close: async () => {
            failAt('close')
            disk.files.set(file, await new Blob(written).arrayBuffer())
          },
        }
      },
    }
  },
  removeEntry: async (file: string) => {
    disk.files.delete(file)
  },
}

beforeEach(() => {
  disk.files.clear()
  disk.fail = null
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: {
      getDirectory: async () => {
        failAt('open')
        return { getDirectoryHandle: async () => directory }
      },
    },
  })
})

afterAll(() => {
  Reflect.deleteProperty(navigator, 'storage')
})

const open = async (options: {
  from?: typeof source
  measured?: Float32Array | null
  stillWanted?: boolean
}) => {
  const decodes: number[] = []
  const result = await cachedPeaks(
    'song',
    options.from ?? source,
    async () => {
      decodes.push(1)
      return options.measured === undefined ? peaks : options.measured
    },
    () => options.stillWanted ?? true
  )
  await Bun.sleep(1)
  return { result, decodes: decodes.length }
}

test('the second open reads the same peaks without decoding', async () => {
  expect(await open({})).toEqual({ result: peaks, decodes: 1 })
  expect(await open({})).toEqual({ result: peaks, decodes: 0 })
})

test('peaks can be transferred to the timeline before they are written', async () => {
  const measured = peaks.slice()
  const result = await cachedPeaks(
    'song',
    source,
    async () => measured,
    () => true
  )
  structuredClone(result, { transfer: [measured.buffer] })
  await Bun.sleep(1)
  expect(await open({})).toEqual({ result: peaks, decodes: 0 })
})

test('a replaced media file is decoded again', async () => {
  await open({})
  const quieter = peaks.map((peak) => peak / 2)
  for (const from of [
    { ...source, size: source.size + 1 },
    { ...source, lastModified: source.lastModified + 1 },
  ]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each open replaces the file the next one reads.
    expect(await open({ from, measured: quieter })).toEqual({
      result: quieter,
      decodes: 1,
    })
  }
  expect(await open({})).toEqual({ result: peaks, decodes: 1 })
})

test('a truncated or damaged file is decoded again and repaired', async () => {
  const valid = encodePeaks(peaks, source)
  const damaged = [
    ...[0, 3, 4, 23, 24, 25, valid.byteLength - 4, valid.byteLength - 1].map(
      (length) => valid.slice(0, length)
    ),
    new ArrayBuffer(valid.byteLength),
    ...Array.from({ length: valid.byteLength / 4 }, (_, index) => {
      const bytes = valid.slice(0)
      new Uint32Array(bytes)[index]! ^= 1 << (index % 32)
      return bytes
    }),
  ]
  for (const bytes of damaged) {
    disk.files.set(name, bytes)
    // oxlint-disable-next-line eslint/no-await-in-loop -- every case uses the same file.
    expect(await open({})).toEqual({ result: peaks, decodes: 1 })
    expect(new Uint8Array(disk.files.get(name)!)).toEqual(new Uint8Array(valid))
  }
})

test('a full disk or missing storage still returns the peaks and leaves no file', async () => {
  for (const step of ['open', 'write', 'close'] as const) {
    disk.fail = step
    // oxlint-disable-next-line eslint/no-await-in-loop -- the failure is shared state.
    expect(await open({})).toEqual({ result: peaks, decodes: 1 })
    expect([...disk.files.keys()]).toEqual([])
  }
})

test('a file without audio, a failed decode or a removed asset saves nothing', async () => {
  expect(await open({ measured: null })).toEqual({ result: null, decodes: 1 })
  expect(await open({ stillWanted: false })).toEqual({
    result: peaks,
    decodes: 1,
  })
  await rejects(
    cachedPeaks(
      'song',
      source,
      () => Promise.reject(new Error('Decoder closed')),
      () => true
    ),
    /Decoder closed/
  )
  await Bun.sleep(1)
  expect([...disk.files.keys()]).toEqual([])
})
