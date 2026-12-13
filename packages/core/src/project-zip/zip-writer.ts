import { crc32 } from './crc32.ts'
import { bytes, u16, u32, u64 } from './zip-bytes.ts'

export type ZipSink = (
  position: number,
  data: Uint8Array<ArrayBuffer>
) => Promise<void>

type ZipSource = {
  size: number
  stream: () =>
    | ReadableStream<Uint8Array<ArrayBuffer>>
    | Promise<ReadableStream<Uint8Array<ArrayBuffer>>>
}

export type ZipInput = { path: string; blob: ZipSource }

const MAX32 = 0xff_ff_ff_ff
const UTF8 = 0x08_00

export const writeZip = async (
  sink: ZipSink,
  entries: readonly ZipInput[],
  date: Date,
  onProgress: (written: number) => void = () => {}
) => {
  const time = dosTime(date)
  const state = { offset: 0, copied: 0 }
  const append = async (data: Uint8Array<ArrayBuffer>) => {
    await sink(state.offset, data)
    state.offset += data.length
  }
  const writeEntry = async (entry: ZipInput) => {
    const name = new TextEncoder().encode(entry.path)
    const size = entry.blob.size
    const localOffset = state.offset
    await append(localHeader(name, size, time))
    const crc = await copy(entry.blob, append, (chunk) => {
      state.copied += chunk
      onProgress(state.copied)
    })
    await sink(localOffset + 14, u32(crc))
    return centralRecord(name, size, crc, localOffset, time)
  }
  const central: Uint8Array<ArrayBuffer>[] = []
  for (const entry of entries)
    // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- entries are appended to one file in order
    central.push(await writeEntry(entry))
  const centralOffset = state.offset
  const centralBytes = bytes(...central)
  await append(centralBytes)
  await append(
    endRecords(entries.length, centralBytes.length, centralOffset, state.offset)
  )
}

const copy = async (
  blob: ZipSource,
  append: (data: Uint8Array<ArrayBuffer>) => Promise<void>,
  onChunk: (bytes: number) => void
) => {
  const state = { crc: 0 }
  await (
    await blob.stream()
  ).pipeTo(
    new WritableStream({
      write: async (chunk: Uint8Array<ArrayBuffer>) => {
        state.crc = crc32(chunk, state.crc)
        await append(chunk)
        onChunk(chunk.length)
      },
    })
  )
  return state.crc
}

const localHeader = (
  name: Uint8Array<ArrayBuffer>,
  size: number,
  time: { time: number; date: number }
) => {
  const large = size >= MAX32
  return bytes(
    u32(0x04_03_4b_50),
    u16(large ? 45 : 20),
    u16(UTF8),
    u16(0),
    u16(time.time),
    u16(time.date),
    u32(0),
    u32(large ? MAX32 : size),
    u32(large ? MAX32 : size),
    u16(name.length),
    u16(large ? 20 : 0),
    name,
    large ? bytes(u16(1), u16(16), u64(size), u64(size)) : bytes()
  )
}

const centralRecord = (
  name: Uint8Array<ArrayBuffer>,
  size: number,
  crc: number,
  localOffset: number,
  time: { time: number; date: number }
) => {
  const extra = bytes(
    size >= MAX32 ? bytes(u64(size), u64(size)) : bytes(),
    localOffset >= MAX32 ? u64(localOffset) : bytes()
  )
  const zip64 =
    extra.length > 0 ? bytes(u16(1), u16(extra.length), extra) : extra
  return bytes(
    u32(0x02_01_4b_50),
    u16(45),
    u16(zip64.length > 0 ? 45 : 20),
    u16(UTF8),
    u16(0),
    u16(time.time),
    u16(time.date),
    u32(crc),
    u32(Math.min(size, MAX32)),
    u32(Math.min(size, MAX32)),
    u16(name.length),
    u16(zip64.length),
    u16(0),
    u16(0),
    u16(0),
    u32(0),
    u32(Math.min(localOffset, MAX32)),
    name,
    zip64
  )
}

const endRecords = (
  count: number,
  centralSize: number,
  centralOffset: number,
  recordOffset: number
) => {
  const large =
    count >= 0xff_ff || centralOffset >= MAX32 || centralSize >= MAX32
  return bytes(
    large
      ? bytes(
          u32(0x06_06_4b_50),
          u64(44),
          u16(45),
          u16(45),
          u32(0),
          u32(0),
          u64(count),
          u64(count),
          u64(centralSize),
          u64(centralOffset),
          u32(0x07_06_4b_50),
          u32(0),
          u64(recordOffset),
          u32(1)
        )
      : bytes(),
    u32(0x06_05_4b_50),
    u16(0),
    u16(0),
    u16(Math.min(count, 0xff_ff)),
    u16(Math.min(count, 0xff_ff)),
    u32(Math.min(centralSize, MAX32)),
    u32(Math.min(centralOffset, MAX32)),
    u16(0)
  )
}

const dosTime = (date: Date) => ({
  time:
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    Math.floor(date.getSeconds() / 2),
  date:
    (Math.max(date.getFullYear() - 1980, 0) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate(),
})
