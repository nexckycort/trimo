export const RATE = 48_000

export const clicksWav = (seconds: number, everySeconds: number) =>
  wavOf(seconds, (frame) =>
    frame % (RATE * everySeconds) < RATE / 50 ? Math.sin(frame / 3) * 0.8 : 0
  )

export const toneWav = (seconds: number, hertz: number) =>
  wavOf(seconds, (frame) => Math.sin((2 * Math.PI * hertz * frame) / RATE) / 2)

export const wavOf = (seconds: number, sampleAt: (frame: number) => number) => {
  const frames = RATE * seconds
  const bytes = new DataView(new ArrayBuffer(44 + frames * 2))
  const text = (offset: number, value: string) =>
    new TextEncoder()
      .encode(value)
      .forEach((byte, index) => bytes.setUint8(offset + index, byte))
  text(0, 'RIFF')
  bytes.setUint32(4, 36 + frames * 2, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, RATE, true)
  bytes.setUint32(28, RATE * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, frames * 2, true)
  Array.from({ length: frames }, (_, frame) => {
    bytes.setInt16(44 + frame * 2, Math.round(sampleAt(frame) * 32_767), true)
  })
  return Buffer.from(bytes.buffer)
}
