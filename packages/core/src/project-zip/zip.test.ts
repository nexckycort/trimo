import { describe, expect, test } from 'bun:test'
import { crc32 } from './crc32.ts'
import { bytes, u16, u32 } from './zip-bytes.ts'
import {
  entryStream,
  entryText,
  readZipEntries,
  type ZipEntry,
} from './zip-reader.ts'
import { writeZip, type ZipSink } from './zip-writer.ts'

const memorySink = () => {
  const state = { data: new Uint8Array(0) }
  const sink: ZipSink = async (position, data) => {
    const end = position + data.length
    if (end > state.data.length) {
      const grown = new Uint8Array(end)
      grown.set(state.data)
      state.data = grown
    }
    state.data.set(data, position)
  }
  return { sink, blob: () => new Blob([state.data]) }
}

const text = (value: string) => new Blob([value])

const named = (entries: readonly ZipEntry[], name: string) => {
  const entry = entries.find((candidate) => candidate.name === name)
  if (!entry) throw new Error(`No ${name} in the archive`)
  return entry
}

const bitwiseCrc32 = (data: Uint8Array, previous = 0) =>
  ~data.reduce(
    (crc, byte) =>
      Array.from({ length: 8 }).reduce<number>(
        (value) => (value & 1 ? 0xed_b8_83_20 ^ (value >>> 1) : value >>> 1),
        crc ^ byte
      ),
    ~previous
  ) >>> 0

describe('crc32', () => {
  test('matches the standard check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcb_f4_39_26)
  })

  test('can be computed in chunks', () => {
    const data = new TextEncoder().encode('hello, trimo')
    expect(crc32(data.subarray(5), crc32(data.subarray(0, 5)))).toBe(
      crc32(data)
    )
  })

  test('matches a bit-by-bit checksum for every length around its 16-byte blocks', () => {
    const data = Uint8Array.from(
      { length: 200 },
      (_, index) => Math.imul(index + 1, 2_654_435_761) >>> 24
    )
    for (let length = 0; length <= 70; length++) {
      const part = data.subarray(3, 3 + length)
      expect(crc32(part)).toBe(bitwiseCrc32(part))
      expect(crc32(part, 0xde_ad_be_ef)).toBe(bitwiseCrc32(part, 0xde_ad_be_ef))
    }
    expect(crc32(data.subarray(37), crc32(data.subarray(0, 37)))).toBe(
      bitwiseCrc32(data)
    )
  })
})

describe('writeZip and readZipEntries', () => {
  test('round-trip stored entries with their names and sizes', async () => {
    const zip = memorySink()
    const media = new Uint8Array(300_000).map((_, index) => index % 251)
    const progress: number[] = []
    await writeZip(
      zip.sink,
      [
        { path: 'manifest.json', blob: text('{"format":"trimo-project"}') },
        { path: 'media/clip ñ.mp4', blob: new Blob([media]) },
      ],
      new Date(2026, 11, 5, 10, 30),
      (written) => progress.push(written)
    )
    const archive = zip.blob()
    const entries = await readZipEntries(archive)
    expect(
      entries.map((entry) => [entry.name, entry.method, entry.size])
    ).toEqual([
      ['manifest.json', 0, 26],
      ['media/clip ñ.mp4', 0, 300_000],
    ])
    expect(await entryText(archive, named(entries, 'manifest.json'))).toBe(
      '{"format":"trimo-project"}'
    )
    expect(
      new Uint8Array(
        await new Response(
          await entryStream(archive, named(entries, 'media/clip ñ.mp4'))
        ).arrayBuffer()
      )
    ).toEqual(media)
    expect(progress.at(-1)).toBe(300_026)
  })

  test('a damaged entry fails its checksum', async () => {
    const zip = memorySink()
    await writeZip(
      zip.sink,
      [{ path: 'a.json', blob: text('{"a":1}') }],
      new Date()
    )
    const archive = new Uint8Array(await zip.blob().arrayBuffer())
    archive[30 + 'a.json'.length + 2] = 'b'.charCodeAt(0)
    const damaged = new Blob([archive])
    const entries = await readZipEntries(damaged)
    await expect(entryText(damaged, named(entries, 'a.json'))).rejects.toThrow(
      'Damaged entry'
    )
  })

  test('an entry that inflates past its declared size is rejected', async () => {
    const zip = memorySink()
    await writeZip(
      zip.sink,
      [{ path: 'a.json', blob: text('{"a":1}'.repeat(100)) }],
      new Date()
    )
    const archive = zip.blob()
    const entry = named(await readZipEntries(archive), 'a.json')
    await expect(entryText(archive, { ...entry, size: 10 })).rejects.toThrow(
      'Damaged entry'
    )
  })

  test('read deflated entries with a data descriptor, as Android writes them', async () => {
    const content = new TextEncoder().encode('{"version":2}'.repeat(20))
    const deflated = new Uint8Array(
      await new Response(
        new Blob([content])
          .stream()
          .pipeThrough(new CompressionStream('deflate-raw'))
      ).arrayBuffer()
    )
    const name = new TextEncoder().encode('project.json')
    const local = bytes(
      u32(0x04_03_4b_50),
      u16(20),
      u16(0x08),
      u16(8),
      u16(0),
      u16(0),
      u32(0),
      u32(0),
      u32(0),
      u16(name.length),
      u16(0),
      name,
      deflated,
      u32(0x08_07_4b_50),
      u32(crc32(content)),
      u32(deflated.length),
      u32(content.length)
    )
    const central = bytes(
      u32(0x02_01_4b_50),
      u16(20),
      u16(20),
      u16(0x08),
      u16(8),
      u16(0),
      u16(0),
      u32(crc32(content)),
      u32(deflated.length),
      u32(content.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(0),
      name
    )
    const end = bytes(
      u32(0x06_05_4b_50),
      u16(0),
      u16(0),
      u16(1),
      u16(1),
      u32(central.length),
      u32(local.length),
      u16(0)
    )
    const archive = new Blob([bytes(local, central, end)])
    const entries = await readZipEntries(archive)
    expect(await entryText(archive, named(entries, 'project.json'))).toBe(
      '{"version":2}'.repeat(20)
    )
  })

  test('a file that is not a zip is rejected', async () => {
    await expect(
      readZipEntries(text('not a zip at all, just some text'))
    ).rejects.toThrow()
  })
})
