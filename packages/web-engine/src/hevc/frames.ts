import type { HEVCFrame } from '@hevcjs/core/decoder'

export type PackedFrame = {
  format: 'I420' | 'I420P10'
  data: Uint8Array | Uint16Array
  width: number
  height: number
  cvsId: number
  poc: number
}

export type StreamConfig = {
  profileIdc: number | null
  chromaFormatIdc: number | null
  bitDepthLuma: number | null
  nalLengthSize: number
  parameterSets: Uint8Array | null
}

// Structural stand-in for the DOM's VideoDecoderConfig, whose global type is
// missing in some host libs.
export type DecoderConfig = {
  codec: string
  description?: AllowSharedBufferSource
}

const toUint8Array = (source: AllowSharedBufferSource) =>
  ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source)

export const readStreamConfig = (
  codecString: string,
  description: AllowSharedBufferSource | undefined
): StreamConfig => {
  if (!description)
    return {
      profileIdc: profileFromCodecString(codecString),
      chromaFormatIdc: null,
      bitDepthLuma: null,
      nalLengthSize: 0,
      parameterSets: null,
    }
  const record = toUint8Array(description)
  if (record.byteLength < 23)
    throw new Error('HEVC decoder config description is too short')
  const nalUnits: Uint8Array[] = []
  const numArrays = record[22]!
  let offset = 23
  for (let array = 0; array < numArrays; array++) {
    if (offset + 3 > record.byteLength)
      throw new Error('Truncated HEVC decoder config description')
    const numNalus = (record[offset + 1]! << 8) | record[offset + 2]!
    offset += 3
    for (let nal = 0; nal < numNalus; nal++) {
      if (offset + 2 > record.byteLength)
        throw new Error('Truncated HEVC decoder config description')
      const size = (record[offset]! << 8) | record[offset + 1]!
      offset += 2
      if (offset + size > record.byteLength)
        throw new Error('Truncated HEVC decoder config description')
      nalUnits.push(record.subarray(offset, offset + size))
      offset += size
    }
  }
  return {
    profileIdc: record[1]! & 31,
    chromaFormatIdc: record[16]! & 3,
    bitDepthLuma: (record[17]! & 7) + 8,
    nalLengthSize: (record[21]! & 3) + 1,
    parameterSets: nalUnits.length > 0 ? joinAnnexB(nalUnits) : null,
  }
}

export const packetToAnnexB = (data: Uint8Array, nalLengthSize: number) => {
  if (nalLengthSize === 0) return data
  const nalUnits: Uint8Array[] = []
  let offset = 0
  while (offset + nalLengthSize <= data.byteLength) {
    let size = 0
    for (let index = 0; index < nalLengthSize; index++)
      size = size * 256 + data[offset + index]!
    offset += nalLengthSize
    if (offset + size > data.byteLength)
      throw new Error('NAL unit overruns its packet')
    nalUnits.push(data.subarray(offset, offset + size))
    offset += size
  }
  return joinAnnexB(nalUnits)
}

const joinAnnexB = (nalUnits: readonly Uint8Array[]) => {
  const out = new Uint8Array(
    nalUnits.reduce((sum, nal) => sum + 4 + nal.byteLength, 0)
  )
  let offset = 0
  for (const nal of nalUnits) {
    out[offset + 3] = 1
    out.set(nal, offset + 4)
    offset += 4 + nal.byteLength
  }
  return out
}

const profileFromCodecString = (codec: string) => {
  const match = /^(?:hev1|hvc1)\.[A-C]?(\d+)\./i.exec(codec)
  return match ? Number(match[1]) : null
}

export const packFrame = (frame: HEVCFrame, i420p10: boolean): PackedFrame => {
  const ySize = frame.y.length
  const cSize = frame.cb.length
  const { width, height, cvsId, poc } = frame
  if (frame.bitDepth === 10 && i420p10) {
    const data = new Uint16Array(ySize + 2 * cSize)
    data.set(frame.y)
    data.set(frame.cb, ySize)
    data.set(frame.cr, ySize + cSize)
    return { format: 'I420P10', data, width, height, cvsId, poc }
  }
  const data = new Uint8Array(ySize + 2 * cSize)
  if (frame.bitDepth > 8) {
    const shift = frame.bitDepth - 8
    let offset = 0
    for (const plane of [frame.y, frame.cb, frame.cr]) {
      for (let index = 0; index < plane.length; index++)
        data[offset + index] = plane[index]! >> shift
      offset += plane.length
    }
  } else {
    data.set(frame.y)
    data.set(frame.cb, ySize)
    data.set(frame.cr, ySize + cSize)
  }
  return { format: 'I420', data, width, height, cvsId, poc }
}

type Slot = { timestamp: number; duration: number }
type Picture = { cvsId: number; poc: number }

const displaysBefore = (a: Picture, b: Picture) =>
  a.cvsId !== b.cvsId ? a.cvsId < b.cvsId : a.poc < b.poc

// Maps output frames, which arrive in display order, onto the timestamps of
// the packets that carried them. Pictures that never output (§C.3.1) release
// their slot without a frame.
export class OutputTimestamps {
  #pending: Slot[] = []
  #suppressed: Picture[] = []

  add(slot: Slot) {
    let index = this.#pending.length
    while (index > 0 && this.#pending[index - 1]!.timestamp > slot.timestamp)
      index--
    this.#pending.splice(index, 0, slot)
  }

  noteSuppressed(pictures: readonly Picture[]) {
    this.#suppressed.push(...pictures)
  }

  next(frame: Picture): Slot | null {
    for (let index = this.#suppressed.length - 1; index >= 0; index--) {
      const picture = this.#suppressed[index]!
      if (!displaysBefore(picture, frame)) continue
      this.#suppressed.splice(index, 1)
      this.#pending.shift()
    }
    return this.#pending.shift() ?? null
  }

  reset() {
    this.#pending.length = 0
    this.#suppressed.length = 0
  }
}
