export const beat = 0.5

export type Section = { kind: 'drop' | 'build' | 'end'; beats: number }

export type ScoreOptions = { drive?: boolean; accents?: readonly number[] }

const rate = 48_000
const tonic: [number, number, number] = [57, 60, 64]
const progression: [number, number, number][] = [
  tonic,
  [53, 57, 60],
  [48, 52, 55],
  [55, 59, 62],
]
const pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const lowpass = (cutoff: number) => 1 - Math.exp((-2 * Math.PI * cutoff) / rate)

const random = (seed: number) => {
  const state = { value: seed }
  return () => {
    state.value = (state.value * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state.value / 2_147_483_648 - 1
  }
}

const blep = (phase: number, step: number) => {
  if (phase < step) {
    const t = phase / step
    return t + t - t * t - 1
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step
    return t * t + t + t + 1
  }
  return 0
}

const saw = (phase: number) => {
  const state = { phase }
  return (frequency: number) => {
    const step = frequency / rate
    state.phase = (state.phase + step) % 1
    return 2 * state.phase - 1 - blep(state.phase, step)
  }
}

const filter = () => {
  const state = { value: 0 }
  return (input: number, amount: number) => {
    state.value += amount * (input - state.value)
    return state.value
  }
}

export const score = (
  sections: readonly Section[],
  options: ScoreOptions = {}
) => {
  const seconds =
    sections.reduce((total, section) => total + section.beats, 0) * beat
  const frames = Math.ceil((seconds + 0.05) * rate)
  const left = new Float32Array(frames)
  const right = new Float32Array(frames)
  const noise = random(7)
  const bassOsc = saw(0)
  const bassFilter = filter()
  const padOscs = Array.from(
    { length: 3 },
    (_, voice) =>
      [saw((voice * 0.74) % 1), saw((voice * 0.74 + 0.37) % 1)] as const
  )
  const padFilters = [filter(), filter()] as const
  const hatFilter = filter()
  const clapFilter = filter()
  const riserFilter = filter()
  const leadOscs = Array.from({ length: 3 }, (_, voice) => saw(voice * 0.31))
  const leadFilter = filter()
  const accents = options.accents ?? []
  const plan = sections.flatMap((section, index) => {
    const start = sections
      .slice(0, index)
      .reduce((total, item) => total + item.beats, 0)
    return Array.from({ length: section.beats }, (_, offset) => ({
      kind: section.kind,
      beatInSection: offset,
      sectionBeats: section.beats,
      globalBeat: start + offset,
    }))
  })
  const impacts = sections.flatMap((section, index) =>
    section.kind === 'build'
      ? []
      : [
          sections
            .slice(0, index)
            .reduce((total, item) => total + item.beats, 0) * beat,
        ]
  )

  for (let frame = 0; frame < frames; frame += 1) {
    const time = frame / rate
    const slot = plan[Math.min(plan.length - 1, Math.floor(time / beat))]
    if (!slot) continue
    const inBeat = time - slot.globalBeat * beat
    const sixteenth = inBeat % (beat / 4)
    const eighth = inBeat % (beat / 2)
    const step = Math.floor(inBeat / (beat / 4))
    const chord =
      progression[Math.floor(slot.globalBeat / 4) % progression.length] ?? tonic
    const white = noise()
    const hat = white - hatFilter(white, lowpass(7000))

    const drums = slot.kind === 'drop'
    const kickEnv = Math.exp(-inBeat * 9)
    const kick = drums
      ? Math.sin(
          2 *
            Math.PI *
            (45 * inBeat + (105 / 28) * (1 - Math.exp(-28 * inBeat)))
        ) *
          kickEnv *
          1.25 +
        (inBeat < 0.004 ? white * 0.3 : 0)
      : 0
    const pump = drums ? Math.min(1, 0.15 + inBeat * 5.5) : 1
    const clapHit = drums && slot.globalBeat % 2 === 1
    const clapTime =
      inBeat - (inBeat > 0.022 ? 0.022 : inBeat > 0.011 ? 0.011 : 0)
    const clapBand = clapFilter(white, lowpass(2600))
    const clap = clapHit
      ? (white - clapBand * 0.6) * Math.exp(-clapTime * 38) * 0.42
      : 0
    const open = step === 2
    const hats = drums
      ? hat *
        Math.exp(-sixteenth * (open ? 22 : 95)) *
        (open ? 0.32 : step % 2 ? 0.16 : 0.22)
      : 0

    const root = chord[0] - 24
    const bassGate =
      drums || slot.kind === 'build'
        ? eighth > 0.02 && eighth < beat / 2 - 0.02
        : false
    const bassCutoff = drums ? 380 + 900 * Math.exp(-eighth * 12) : 260
    const bass = bassGate
      ? bassFilter(bassOsc(pitch(root)), lowpass(bassCutoff)) *
        0.45 *
        pump *
        (slot.kind === 'build' ? 0.6 : 1)
      : bassFilter(0, lowpass(200))

    const buildProgress =
      slot.kind === 'build'
        ? (slot.beatInSection + inBeat / beat) / slot.sectionBeats
        : 0
    const endFade =
      slot.kind === 'end'
        ? Math.max(
            0,
            1 -
              (slot.beatInSection * beat + inBeat) / (slot.sectionBeats * beat)
          )
        : 1
    const padCutoff =
      slot.kind === 'build'
        ? 600 + 5200 * buildProgress
        : slot.kind === 'end'
          ? 1800 * endFade + 300
          : 2600
    const stab = drums ? Math.exp(-eighth * 7) * 0.6 + 0.4 : 1
    const padLevel =
      (slot.kind === 'end' ? 0.34 * endFade ** 1.5 : 0.16) * pump * stab
    const pad = ([0, 1] as const).map((side) => {
      const sum = padOscs.reduce(
        (total, pair, voice) =>
          total +
          pair[side](pitch(chord[voice] ?? chord[0]) * (side ? 1.006 : 0.994)),
        0
      )
      return padFilters[side](sum / 3, lowpass(padCutoff)) * padLevel
    })

    const rollRate = buildProgress < 0.5 ? 4 : buildProgress < 0.8 ? 8 : 16
    const rollTime = inBeat % ((beat * (4 / rollRate)) / 4)
    const roll =
      slot.kind === 'build' && buildProgress < 0.94
        ? (white - clapBand * 0.5) *
          Math.exp(-rollTime * 45) *
          (0.08 + 0.32 * buildProgress)
        : 0
    const riserTone = riserFilter(
      white,
      lowpass(400 + 9000 * buildProgress ** 2)
    )
    const riser =
      slot.kind === 'build' ? riserTone * buildProgress ** 2 * 0.55 : 0

    const sinceImpact = impacts.reduce(
      (closest, at) =>
        time >= at && time - at < closest ? time - at : closest,
      Number.POSITIVE_INFINITY
    )
    const boom = Number.isFinite(sinceImpact)
      ? Math.sin(
          2 *
            Math.PI *
            (38 * sinceImpact + 2.2 * (1 - Math.exp(-14 * sinceImpact)))
        ) *
          Math.exp(-sinceImpact * 3.2) *
          0.7 +
        hat * Math.exp(-sinceImpact * 2.4) * 0.3
      : 0

    const offbeat = drums && Math.floor(inBeat / (beat / 2)) === 1
    const lead =
      options.drive && offbeat
        ? leadFilter(
            leadOscs.reduce(
              (total, osc, voice) =>
                total + osc(pitch((chord[voice] ?? chord[0]) + 12)),
              0
            ) / 3,
            lowpass(1400 + 4200 * Math.exp(-eighth * 10))
          ) *
          Math.exp(-eighth * 9) *
          0.34
        : leadFilter(0, lowpass(1400))
    const sinceAccent = accents.reduce(
      (closest, at) =>
        time >= at && time - at < closest ? time - at : closest,
      Number.POSITIVE_INFINITY
    )
    const accent = Number.isFinite(sinceAccent)
      ? hat * Math.exp(-sinceAccent * 30) * 0.5 +
        Math.sin(2 * Math.PI * 70 * sinceAccent) *
          Math.exp(-sinceAccent * 16) *
          0.35
      : 0
    const driven = options.drive ? Math.tanh(bass * 3.2) * 0.42 : bass
    const center =
      kick +
      clap * (options.drive ? 1.35 : 1) +
      driven +
      roll +
      riser +
      boom +
      lead +
      accent
    const fadeIn = Math.min(1, time / 0.01)
    const fadeOut = Math.min(1, Math.max(0, (seconds - time) / 0.05))
    left[frame] = (center + (pad[0] ?? 0) + hats * 0.8) * fadeIn * fadeOut
    right[frame] = (center + (pad[1] ?? 0) + hats * 1.2) * fadeIn * fadeOut
  }

  const peak = Math.max(
    ...[left, right].map((channel) =>
      channel.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
    )
  )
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
  for (let frame = 0; frame < frames; frame += 1) {
    bytes.setInt16(
      44 + frame * 4,
      (((left[frame] ?? 0) * 0.9) / peak) * 32767,
      true
    )
    bytes.setInt16(
      46 + frame * 4,
      (((right[frame] ?? 0) * 0.9) / peak) * 32767,
      true
    )
  }
  return bytes.buffer
}
