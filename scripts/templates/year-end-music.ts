import { $ } from 'bun'
import {
  createBus,
  createFilter,
  createNoise,
  duck,
  echo,
  frequency,
  master,
  mix,
  play,
  reverb,
  saw,
  toWav,
} from './synth.ts'

const BEAT_S = 0.5
const DROP = 8
const BREAK = 24
const COUNTDOWN = 30
const MIDNIGHT = 36
const FAREWELL = 48
const END = 56

const lengthS = END * BEAT_S
const drums = createBus(lengthS)
const synths = createBus(lengthS)
const bells = createBus(lengthS)
const effects = createBus(lengthS)
const noise = createNoise(2026)

const range = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.ceil((to - from) / step) },
    (_, index) => from + index * step
  )

const kick = (beat: number, gain = 0.95) =>
  play(drums, beat * BEAT_S, 0.32, gain, 0, (time) => {
    const phase = 46 * time + (120 / 32) * (1 - Math.exp(-32 * time))
    return (
      Math.sin(2 * Math.PI * phase) * Math.exp(-time * 9) +
      noise() * 0.3 * Math.exp(-time * 400)
    )
  })

const clap = (beat: number, gain = 0.5) => {
  const filter = createFilter()
  play(drums, beat * BEAT_S, 0.25, gain, 0.05, (time) => {
    const burst = time < 0.03 ? 1 - (time % 0.01) * 70 : Math.exp(-time * 18)
    return filter(noise(), 1700, 0.7).band * burst * 1.6
  })
}

const hat = (beat: number, gain: number, decay = 55) => {
  const filter = createFilter()
  play(
    drums,
    beat * BEAT_S,
    0.16,
    gain,
    beat % 1 === 0.5 ? 0.25 : -0.25,
    (time) => filter(noise(), 6200, 1).high * Math.exp(-time * decay)
  )
}

const chord = (
  beat: number,
  beats: number,
  notes: readonly number[],
  gain: number,
  cutoff: (progress: number) => number
) =>
  notes.forEach((note) =>
    [-1, 0, 1].forEach((side) => {
      const filter = createFilter()
      const pitch = frequency(note) * (1 + side * 0.006)
      const offset = Math.abs(noise())
      play(
        synths,
        beat * BEAT_S,
        beats * BEAT_S,
        gain / notes.length,
        side * 0.75,
        (time, progress) =>
          filter(saw(pitch * time + offset), cutoff(progress), 0.9).low *
          Math.min(1, time * 80)
      )
    })
  )

const bass = (beat: number, beats: number, note: number, gain = 0.5) => {
  const filter = createFilter()
  const pitch = frequency(note)
  play(synths, beat * BEAT_S, beats * BEAT_S, gain, 0, (time) => {
    const body = Math.sin(2 * Math.PI * pitch * time) * 0.8
    return (
      body +
      filter(saw(pitch * time), 260 + 900 * Math.exp(-time * 14), 0.6).low * 0.7
    )
  })
}

const bell = (
  beat: number,
  beats: number,
  note: number,
  gain: number,
  pan = 0
) => {
  const pitch = frequency(note)
  play(bells, beat * BEAT_S, beats * BEAT_S + 0.5, gain, pan, (time) => {
    const shine = Math.sin(2 * Math.PI * pitch * 3.5 * time)
    return (
      Math.sin(2 * Math.PI * pitch * time + shine * 1.8 * Math.exp(-time * 9)) *
      Math.exp(-time * 3.2) *
      Math.min(1, time * 400)
    )
  })
}

const riser = (beat: number, beats: number, gain: number) => {
  const filter = createFilter()
  play(
    effects,
    beat * BEAT_S,
    beats * BEAT_S,
    gain,
    0,
    (_, progress) =>
      filter(noise(), 300 + 5500 * progress ** 2, 0.35).band * progress ** 2
  )
}

const impact = (beat: number, gain: number) => {
  const filter = createFilter()
  play(effects, beat * BEAT_S, 2.4, gain, 0, (time) => {
    const boom = Math.sin(
      2 * Math.PI * (34 * time + (60 / 9) * (1 - Math.exp(-9 * time)))
    )
    const crash = filter(noise(), 5200, 1.1).high
    return boom * Math.exp(-time * 2.6) + crash * 0.32 * Math.exp(-time * 2.4)
  })
}

const tick = (beat: number, gain: number, pitch = 1900) =>
  play(
    effects,
    beat * BEAT_S,
    0.06,
    gain,
    0,
    (time) => Math.sin(2 * Math.PI * pitch * time) * Math.exp(-time * 90)
  )

const firework = (beat: number, pan: number, gain: number) => {
  const filter = createFilter()
  play(effects, beat * BEAT_S, 1.1, gain, pan, (time) => {
    const pop = noise() * Math.exp(-time * 26)
    const crackle =
      time > 0.18 && noise() > 0.985 ? noise() * 2.4 * Math.exp(-time * 2.4) : 0
    return filter(pop + crackle, 2600, 0.8).band
  })
}

const rewind = (beat: number, beats: number, gain: number) => {
  const filter = createFilter()
  play(effects, beat * BEAT_S, beats * BEAT_S, gain, 0, (time, progress) => {
    const flutter =
      0.55 + 0.45 * Math.sin(2 * Math.PI * (9 + 14 * progress) * time)
    const squeal = saw((420 + 900 * progress) * time * (1 + progress)) * 0.12
    return (
      filter(noise() * 0.5 + squeal, 900 + 2600 * progress, 0.5).band * flutter
    )
  })
}

const DM = [62, 65, 69, 72]
const BB = [58, 62, 65, 69]
const F = [60, 65, 69, 72]
const C = [60, 64, 67, 72]

chord(
  0,
  4,
  DM.map((note) => note - 12),
  0.3,
  (at) => 260 + 260 * at
)
chord(
  4,
  4,
  BB.map((note) => note - 12),
  0.34,
  (at) => 420 + 2400 * at ** 2
)
range(0, 8, 1).forEach((beat) => tick(beat, 0.22, beat % 2 === 0 ? 1500 : 1900))
play(effects, 0, 8 * BEAT_S, 0.018, 0, () => noise())
rewind(0, 1.6, 0.4)
rewind(6.4, 1.6, 0.6)
riser(4, 4, 0.75)

impact(DROP, 0.8)
const DROP_BARS = [
  { at: 8, notes: DM, root: 38 },
  { at: 12, notes: BB, root: 34 },
  { at: 16, notes: F, root: 41 },
  { at: 20, notes: C, root: 36 },
]
DROP_BARS.forEach(({ at, notes, root }) => {
  ;[0, 1.5, 3].forEach((offset, index) =>
    chord(
      at + offset,
      index === 2 ? 1 : 1.5,
      notes,
      0.62,
      (progress) => 900 + 5200 * (1 - progress) ** 2
    )
  )
  range(0, 4, 0.5).forEach((offset) =>
    bass(at + offset, 0.45, root + (offset % 1 === 0.5 ? 12 : 0))
  )
  ;[0, 2, 1, 3, 2, 3, 1, 2, 0, 2, 1, 3, 2, 3, 2, 1].forEach((step, index) =>
    bell(at + index / 4, 0.25, notes[step]! + 12, 0.13, index % 2 ? 0.4 : -0.4)
  )
})
range(DROP, BREAK, 1).forEach((beat) => kick(beat))
range(DROP + 1, BREAK, 2).forEach((beat) => clap(beat))
range(DROP, BREAK, 0.5).forEach((beat) => hat(beat, beat % 1 ? 0.3 : 0.12))
range(BREAK - 1, BREAK, 0.25).forEach((beat) => clap(beat, 0.28))

chord(BREAK, 3, BB, 0.36, () => 1100)
chord(BREAK + 3, 3, C, 0.38, (at) => 1100 + 900 * at)
;[77, 74, 70, 76, 72, 79].forEach((note, index) =>
  bell(BREAK + index, 1, note, 0.24, index % 2 ? 0.3 : -0.3)
)

const sizzle = (beat: number, beats: number, gain: number) => {
  const filter = createFilter()
  play(effects, beat * BEAT_S, beats * BEAT_S, gain, 0, (time, progress) => {
    const crackle = noise() > 0.955 ? noise() * 2.2 : noise() * 0.22
    return (
      filter(crackle, 5200, 0.9).high *
      Math.min(1, time * 14) *
      (1 - progress) ** 0.6
    )
  })
}

const whoosh = (beat: number, beats: number, gain: number, side: 1 | -1) => {
  const filter = createFilter()
  play(
    effects,
    beat * BEAT_S,
    beats * BEAT_S,
    gain,
    side * 0.4,
    (_, at) =>
      filter(noise(), 500 + 4200 * Math.sin(Math.PI * at), 0.4).band *
      Math.sin(Math.PI * at) ** 2
  )
}

range(COUNTDOWN, MIDNIGHT, 2).forEach((beat, index) => {
  impact(beat, 0.62 + index * 0.12)
  whoosh(beat - 0.35, 0.8, 0.55, index % 2 ? 1 : -1)
  sizzle(beat, 1.9, 0.5)
  chord(
    beat,
    1.9,
    [38, 50, 57 + index, 62 + index * 2],
    0.34,
    (at) => 500 + 1500 * at
  )
  bell(beat, 1.5, 74 + index * 3, 0.3)
  kick(beat + 1, 0.4)
  kick(beat + 1.25, 0.28)
})
riser(33, 2.7, 1.05)
range(34, 35.5, 0.25).forEach((beat) => clap(beat, 0.1 + (beat - 34) * 0.12))

impact(MIDNIGHT, 1.05)
const FINALE_BARS = [
  { at: 36, beats: 4, notes: F, root: 41 },
  { at: 40, beats: 4, notes: C, root: 36 },
  { at: 44, beats: 2, notes: BB, root: 34 },
  { at: 46, beats: 2, notes: C, root: 36 },
]
FINALE_BARS.forEach(({ at, beats, notes, root }) => {
  chord(at, beats, notes, 0.66, (progress) => 5600 - 2600 * progress)
  range(0, beats, 0.5).forEach((offset) =>
    bass(at + offset, 0.45, root + (offset % 1 === 0.5 ? 12 : 0))
  )
})
range(MIDNIGHT, FAREWELL, 1).forEach((beat) => kick(beat))
range(MIDNIGHT + 1, FAREWELL, 2).forEach((beat) => clap(beat, 0.55))
range(MIDNIGHT, FAREWELL, 0.5).forEach((beat) =>
  hat(beat, beat % 1 ? 0.32 : 0.14)
)

const AULD_LANG_SYNE = [
  [35, 1, 72],
  [36, 1.5, 77],
  [37.5, 0.5, 77],
  [38, 1, 77],
  [39, 1, 81],
  [40, 1.5, 79],
  [41.5, 0.5, 77],
  [42, 1, 79],
  [43, 1, 81],
  [44, 1.5, 77],
  [45.5, 0.5, 74],
  [46, 1, 74],
  [47, 1, 72],
  [48, 4, 77],
] as const
AULD_LANG_SYNE.forEach(([beat, beats, note]) => {
  bell(beat, beats, note, 0.42, -0.1)
  bell(beat, beats, note + 12, 0.15, 0.3)
  chord(beat, beats, [note], 0.2, () => 3800)
})

impact(FAREWELL, 0.7)
kick(FAREWELL, 0.8)
chord(FAREWELL, 4, [53, ...F], 0.4, (at) => 2600 * (1 - at) + 700)
chord(52, 2, BB, 0.3, () => 1000)
chord(54, 2, [53, ...F], 0.3, (at) => 1000 * (1 - at) + 300)
bass(FAREWELL, 3.6, 29, 0.36)
;[
  [50, 72],
  [51, 74],
  [52, 77],
  [53, 81],
  [54, 84],
].forEach(([beat, note]) => bell(beat!, 2, note!, 0.22, 0.2))
;[0.28, 0.68, 1, 1.5, 2, 2.5, 3, 3.24, 4, 4.24, 4.8].forEach((offset, index) =>
  firework(MIDNIGHT + offset, index % 2 ? 0.6 : -0.6, 0.55)
)
whoosh(MIDNIGHT + 0.9, 1.5, 0.6, 1)
sizzle(MIDNIGHT + 2, 4, 0.34)

duck(
  synths,
  [...range(DROP, BREAK, 1), ...range(MIDNIGHT, FAREWELL + 1, 1)].map(
    (beat) => beat * BEAT_S
  ),
  0.72
)
echo(bells, BEAT_S * 0.75, 0.32)

const output = createBus(lengthS)
const sends = createBus(lengthS)
mix(sends, bells, 0.5)
mix(sends, synths, 0.16)
mix(sends, effects, 0.3)
mix(output, drums, 0.85)
mix(output, synths, 0.8)
mix(output, bells, 0.85)
mix(output, effects, 0.7)
mix(output, reverb(sends), 0.5)
master(output, 0.9, 2)

const wav = `${process.env.TMPDIR ?? '/tmp'}/year-end.wav`
await Bun.write(wav, toWav(output))
await $`ffmpeg -loglevel error -y -i ${wav} -c:a aac -b:a 160k -movflags +faststart ${new URL('../../apps/mobile/assets/templates/year-end-music.m4a', import.meta.url).pathname}`
