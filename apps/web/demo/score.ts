const rate = 48_000
const beat = 60 / 112
const roots = [50, 46, 53, 48]
const motif = [0, 12, 7, 10, 0, 7, 12, 15]
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const wave = (frequency: number, time: number) =>
  Math.sin(2 * Math.PI * frequency * time)

export const score = (seconds: number) => {
  const frames = Math.ceil((seconds + 0.1) * rate)
  const bytes = new DataView(new ArrayBuffer(44 + frames * 4))
  new Uint8Array(bytes.buffer).set(
    new TextEncoder().encode('RIFF    WAVEfmt     ')
  )
  new Uint8Array(bytes.buffer).set(new TextEncoder().encode('data'), 36)
  bytes.setUint32(4, bytes.byteLength - 8, true)
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 2, true)
  bytes.setUint32(24, rate, true)
  bytes.setUint32(28, rate * 4, true)
  bytes.setUint16(32, 4, true)
  bytes.setUint16(34, 16, true)
  bytes.setUint32(40, frames * 4, true)

  const chords = roots.map((root) => ({
    bass: pitch(root - 12),
    pad: [
      pitch(root),
      pitch(root + (root === 53 || root === 46 ? 4 : 3)),
      pitch(root + 7),
    ],
    notes: motif.map((interval) => pitch(root + interval)),
  }))
  for (let frame = 0; frame < frames; frame += 1) {
    const time = frame / rate
    const step = Math.floor(time / (beat / 2))
    const chord = chords[Math.floor(step / 8) % chords.length] ?? chords[0]
    if (!chord) continue
    const pulse = time % beat
    const pick = time % (beat / 2)
    const bar = time % (beat * 4)
    const env = Math.min(1, time / 0.1, Math.max(0, (seconds - time) / 1.25))
    const drift = Math.min(1, bar * 2, (beat * 4 - bar) * 2)
    const note = chord.notes[step % motif.length] ?? chord.bass
    const kick =
      0.16 *
      wave(49, pulse + 0.008 * (1 - Math.exp(-70 * pulse))) *
      Math.exp(-19 * pulse)
    const bass = 0.09 * wave(chord.bass, time) * Math.exp(-7 * pick)
    const pluck =
      (wave(note, pick) + 0.23 * wave(note * 2, pick)) *
      Math.min(1, pick * 130) *
      Math.exp(-16 * pick)
    const hat =
      0.023 * wave(6819, time) * wave(12983, time) * Math.exp(-135 * pick)
    const center = kick + bass + 0.07 * pluck + hat
    const pad =
      chord.pad.reduce((sum, frequency) => sum + wave(frequency, time), 0) *
      drift
    const side = 0.022 * wave(note / 2, pick) * pluck
    bytes.setInt16(
      44 + frame * 4,
      (center + 0.028 * pad + side) * env * 32767,
      true
    )
    bytes.setInt16(
      46 + frame * 4,
      (center + 0.028 * pad - side) * env * 32767,
      true
    )
  }
  return bytes.buffer
}
