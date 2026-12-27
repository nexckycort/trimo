import { crc32 } from './crc32.ts'

export type ZipEntry = {
  name: string
  method: number
  crc: number
  compressedSize: number
  size: number
  localOffset: number
}

const MAX16 = 0xff_ff
const MAX32 = 0xff_ff_ff_ff
const END_RECORD = 22
const MAX_COMMENT = 0xff_ff
const ZIP64_LOCATOR = 20

export const readZipEntries = async (zip: Blob): Promise<ZipEntry[]> => {
  const tailStart = Math.max(
    0,
    zip.size - END_RECORD - MAX_COMMENT - ZIP64_LOCATOR
  )
  const tail = await view(zip, tailStart, zip.size)
  const end = lastSignature(tail, 0x06_05_4b_50)
  if (end === null) throw new Error('No end of central directory')
  const directory = await locateDirectory(zip, tail, tailStart, end)
  const central = await view(
    zip,
    directory.offset,
    directory.offset + directory.size
  )
  return parseCentral(central, directory.count)
}

export const entryStream = async (zip: Blob, entry: ZipEntry) => {
  const header = await view(zip, entry.localOffset, entry.localOffset + 30)
  if (header.getUint32(0, true) !== 0x04_03_4b_50)
    throw new Error(`Bad local header for ${entry.name}`)
  const start =
    entry.localOffset +
    30 +
    header.getUint16(26, true) +
    header.getUint16(28, true)
  return decompress(
    zip.slice(start, start + entry.compressedSize).stream(),
    entry
  ).pipeThrough(checksum(entry))
}

export const entryText = async (zip: Blob, entry: ZipEntry) =>
  new Response(await entryStream(zip, entry)).text()

const decompress = (
  raw: ReadableStream<Uint8Array<ArrayBuffer>>,
  entry: ZipEntry
) => {
  if (entry.method === 0) return raw
  if (entry.method === 8)
    return raw.pipeThrough(new DecompressionStream('deflate-raw'))
  throw new Error(`Unsupported compression ${entry.method}`)
}

const checksum = (entry: ZipEntry) => {
  const state = { crc: 0, size: 0 }
  return new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform: (chunk, controller) => {
      state.crc = crc32(chunk, state.crc)
      state.size += chunk.length
      if (state.size > entry.size)
        throw new Error(`Damaged entry ${entry.name}`)
      controller.enqueue(chunk)
    },
    flush: () => {
      if (state.crc !== entry.crc || state.size !== entry.size)
        throw new Error(`Damaged entry ${entry.name}`)
    },
  })
}

const locateDirectory = async (
  zip: Blob,
  tail: DataView,
  tailStart: number,
  end: number
) => {
  const count = tail.getUint16(end + 10, true)
  const size = tail.getUint32(end + 12, true)
  const offset = tail.getUint32(end + 16, true)
  if (count !== MAX16 && size !== MAX32 && offset !== MAX32)
    return { count, size, offset }
  const locator = end - ZIP64_LOCATOR
  if (locator < 0 || tail.getUint32(locator, true) !== 0x07_06_4b_50)
    throw new Error('No zip64 locator')
  const recordOffset = Number(tail.getBigUint64(locator + 8, true))
  const record =
    recordOffset >= tailStart
      ? new DataView(tail.buffer, tail.byteOffset + recordOffset - tailStart)
      : await view(zip, recordOffset, recordOffset + 56)
  if (record.getUint32(0, true) !== 0x06_06_4b_50)
    throw new Error('No zip64 end record')
  return {
    count: Number(record.getBigUint64(32, true)),
    size: Number(record.getBigUint64(40, true)),
    offset: Number(record.getBigUint64(48, true)),
  }
}

const parseCentral = (central: DataView, count: number) => {
  const decoder = new TextDecoder()
  const state = { at: 0 }
  return Array.from({ length: count }, (): ZipEntry => {
    const at = state.at
    if (central.getUint32(at, true) !== 0x02_01_4b_50)
      throw new Error('Bad central directory')
    const nameLength = central.getUint16(at + 28, true)
    const extraLength = central.getUint16(at + 30, true)
    const commentLength = central.getUint16(at + 32, true)
    state.at = at + 46 + nameLength + extraLength + commentLength
    const zip64 = zip64Values(
      new DataView(
        central.buffer,
        central.byteOffset + at + 46 + nameLength,
        extraLength
      )
    )
    const read = (value: number) =>
      value === MAX32 ? (zip64.shift() ?? value) : value
    const size = read(central.getUint32(at + 24, true))
    const compressedSize = read(central.getUint32(at + 20, true))
    return {
      name: decoder.decode(
        new Uint8Array(central.buffer, central.byteOffset + at + 46, nameLength)
      ),
      method: central.getUint16(at + 10, true),
      crc: central.getUint32(at + 16, true),
      size,
      compressedSize,
      localOffset: read(central.getUint32(at + 42, true)),
    }
  })
}

const zip64Values = (extra: DataView) => {
  const state = { at: 0 }
  while (state.at + 4 <= extra.byteLength) {
    const id = extra.getUint16(state.at, true)
    const length = extra.getUint16(state.at + 2, true)
    if (id === 1)
      return Array.from({ length: Math.floor(length / 8) }, (_, index) =>
        Number(extra.getBigUint64(state.at + 4 + index * 8, true))
      )
    state.at += 4 + length
  }
  return []
}

const lastSignature = (data: DataView, signature: number) => {
  const from = data.byteLength - END_RECORD
  const found = Array.from(
    { length: Math.max(0, from + 1) },
    (_, i) => from - i
  ).find((at) => data.getUint32(at, true) === signature)
  return found ?? null
}

const view = async (blob: Blob, start: number, end: number) =>
  new DataView(await blob.slice(start, end).arrayBuffer())
