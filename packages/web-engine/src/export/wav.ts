export const WAV_HEADER_BYTES = 44

export function wavHeader(frames: number, rate: number, channels: number) {
  const dataBytes = frames * channels * 2
  if (36 + dataBytes > 0xffffffff)
    throw new RangeError('WAV exceeds the RIFF size limit')
  const view = new DataView(new ArrayBuffer(WAV_HEADER_BYTES))
  const text = (at: number, value: string) =>
    Array.from(value, (char, i) => view.setUint8(at + i, char.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, dataBytes, true)
  return new Uint8Array(view.buffer)
}

export function interleavePcm16(
  left: Float32Array,
  right: Float32Array,
  out: Int16Array
) {
  for (let i = 0; i < left.length; i++) {
    out[2 * i] = toInt16(left[i]!)
    out[2 * i + 1] = toInt16(right[i]!)
  }
}

const toInt16 = (sample: number) => {
  const clamped = sample < -1 ? -1 : sample > 1 ? 1 : sample
  return Math.round(clamped < 0 ? clamped * 32768 : clamped * 32767)
}
