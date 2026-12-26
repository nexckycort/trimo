import { createBand, range } from './band.ts'

const DROP = 8
const BREAK = 24
const FINALE = 30
const FAREWELL = 54
const END = 62

const {
  bass,
  bell,
  chord,
  clap,
  hat,
  hiss,
  impact,
  kick,
  pump,
  rewind,
  riser,
  save,
  sub,
  tick,
} = createBand({ beatS: 0.5, lengthS: END * 0.5, seed: 2026 })

const B_MINOR = [59, 62, 66, 69]
const G = [55, 59, 62, 66]
const D = [57, 62, 66, 69]
const A = [57, 61, 64, 69]

chord(
  0,
  4,
  B_MINOR.map((note) => note - 12),
  0.3,
  (at) => 260 + 260 * at
)
chord(
  4,
  4,
  G.map((note) => note - 12),
  0.34,
  (at) => 420 + 2400 * at ** 2
)
range(0, 8, 1).forEach((beat) => tick(beat, 0.22, beat % 2 === 0 ? 1500 : 1900))
hiss(8, 0.018)
rewind(0, 1.6, 0.4)
rewind(6.4, 1.6, 0.6)
riser(4, 4, 0.75)

impact(DROP, 0.8)
const DROP_BARS = [
  { at: 8, notes: B_MINOR, root: 35 },
  { at: 12, notes: G, root: 31 },
  { at: 16, notes: D, root: 38 },
  { at: 20, notes: A, root: 33 },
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

chord(BREAK, 3, G, 0.36, () => 1100)
chord(BREAK + 3, 3, A, 0.38, (at) => 1100 + 900 * at)
;[74, 71, 67, 73, 69, 76].forEach((note, index) =>
  bell(BREAK + index, 1, note, 0.24, index % 2 ? 0.3 : -0.3)
)

riser(BREAK + 2, 4, 1.05)
range(FINALE - 2, FINALE, 0.25).forEach((beat) =>
  clap(beat, 0.1 + (beat - FINALE + 2) * 0.12)
)

impact(FINALE, 1.05)
const FINALE_BARS = [
  { at: 30, beats: 4, notes: D, root: 38 },
  { at: 34, beats: 4, notes: A, root: 33 },
  { at: 38, beats: 4, notes: B_MINOR, root: 35 },
  { at: 42, beats: 4, notes: G, root: 31 },
  { at: 46, beats: 4, notes: D, root: 38 },
  { at: 50, beats: 2, notes: G, root: 31 },
  { at: 52, beats: 2, notes: A, root: 33 },
]
FINALE_BARS.forEach(({ at, beats, notes, root }) => {
  chord(at, beats, notes, 0.66, (progress) => 5600 - 2600 * progress)
  range(0, beats, 0.5).forEach((offset) =>
    bass(at + offset, 0.45, root + (offset % 1 === 0.5 ? 12 : 0))
  )
})
range(FINALE, FAREWELL, 1).forEach((beat) => kick(beat))
range(FINALE + 1, FAREWELL, 2).forEach((beat) => clap(beat, 0.55))
range(FINALE, FAREWELL, 0.5).forEach((beat) =>
  hat(beat, beat % 1 ? 0.32 : 0.14)
)

const MELODY = [
  [29, 1, 69],
  [30, 1.5, 78],
  [31.5, 0.5, 76],
  [32, 2, 74],
  [34, 1.5, 76],
  [35.5, 0.5, 73],
  [36, 2, 69],
  [38, 1.5, 74],
  [39.5, 0.5, 73],
  [40, 2, 71],
  [42, 1.5, 74],
  [43.5, 0.5, 76],
  [44, 2, 79],
  [46, 1.5, 81],
  [47.5, 0.5, 78],
  [48, 2, 74],
  [50, 1, 79],
  [51, 1, 78],
  [52, 1, 76],
  [53, 1, 73],
  [54, 4, 74],
] as const
MELODY.forEach(([beat, beats, note]) => {
  bell(beat, beats, note, 0.42, -0.1)
  bell(beat, beats, note + 12, 0.15, 0.3)
  chord(beat, beats, [note], 0.2, () => 3800)
})

impact(FAREWELL, 0.7)
kick(FAREWELL, 0.8)
chord(FAREWELL, 4, [50, ...D], 0.4, (at) => 2600 * (1 - at) + 700)
chord(58, 2, G, 0.3, () => 1000)
chord(60, 2, [50, ...D], 0.3, (at) => 1000 * (1 - at) + 300)
bass(FAREWELL, 3.6, 26, 0.36)
;[
  [56, 69],
  [57, 71],
  [58, 74],
  [59, 78],
  [60, 81],
].forEach(([beat, note]) => bell(beat!, 2, note!, 0.22, 0.2))

range(4, DROP, 0.5).forEach((beat) => clap(beat, 0.08 + (beat - 4) * 0.05))
;[...DROP_BARS, ...FINALE_BARS].forEach((bar) =>
  sub(bar.at, 'beats' in bar ? bar.beats : 4, bar.root + 12, 0.3)
)

pump([...range(DROP, BREAK, 1), ...range(FINALE, FAREWELL + 1, 1)], 0.82)

await save('year-end', { drive: 0.74, fadeS: 2, echoBeats: 0.75, room: 0.5 })
