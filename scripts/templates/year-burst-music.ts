import { createBand, range } from './band.ts'

const FLASHES = 10
const END = 20.9
const FLASHES_S = 202.7 / 30
const BEAT_S = 2 / 3

const {
  bass,
  chord,
  clap,
  drum,
  hat,
  impact,
  organ,
  pad,
  pump,
  riser,
  save,
  shutter,
  sub,
  tick,
} = createBand({
  beatS: BEAT_S,
  startS: FLASHES_S - FLASHES * BEAT_S,
  lengthS: 14,
  seed: 20,
})

const E_MAJOR = [52, 59, 64, 68]
const BARS = [
  { at: 10, beats: 3, notes: [56, 61, 64, 68], root: 37 },
  { at: 13, beats: 3, notes: [57, 61, 64, 69], root: 33 },
  { at: 16, beats: 2, notes: [56, 59, 64, 71], root: 40 },
  { at: 18, beats: END - 18, notes: [54, 59, 63, 71], root: 35 },
]

pad(-0.1, 5.1, E_MAJOR, 0.6, (at) => 1000 + 500 * at)
pad(5, 5, [52, 57, 61, 68], 0.7, (at) => 1500 + 2600 * at ** 2)
sub(0, FLASHES - 0.1, 40, 0.24)
sub(0, FLASHES - 0.1, 28, 0.24)
const RISE = [0, 1, 2, 3, 2, 1]
range(0, FLASHES, 0.25).forEach((beat, index) =>
  organ(
    beat,
    (beat < 5 ? E_MAJOR : [52, 57, 61, 68])[RISE[index % RISE.length]!]! + 12,
    0.1 + 0.02 * beat,
    index % 2 ? 0.5 : -0.5
  )
)
range(0, FLASHES, 1).forEach((beat) => tick(beat, 0.14, 1500))
range(4, FLASHES, 2).forEach((beat) => drum(beat, 0.3 + beat * 0.03))
range(9, FLASHES, 0.25).forEach((beat) =>
  drum(beat, 0.3 + (beat - 9) * 0.4, 80)
)
riser(6, 4, 1.05)

impact(FLASHES, 1.1)
BARS.forEach(({ at, beats, notes, root }) => {
  pad(at, beats, notes, 0.6, () => 3600)
  sub(at, beats, root, 0.26)
  range(0, beats, 0.25).forEach((offset, index) => {
    bass(at + offset, 0.22, root + (index % 4 === 2 ? 12 : 0), 0.22)
    organ(
      at + offset,
      notes[(index * 3) % 4]! + 12,
      0.24,
      index % 2 ? 0.5 : -0.5
    )
  })
  range(0, beats, 1.5).forEach((offset) =>
    chord(
      at + offset,
      0.75,
      notes,
      0.42,
      (progress) => 900 + 3800 * (1 - progress) ** 2
    )
  )
})
range(FLASHES, END, 0.125).forEach((beat, index) =>
  shutter(beat, index % 4 === 0 ? 0.34 : 0.17, index % 2 ? 0.6 : -0.6)
)
range(FLASHES, END, 1).forEach((beat) => drum(beat, 0.85, 54))
range(FLASHES + 0.75, END, 2).forEach((beat) => drum(beat, 0.6, 66))
range(FLASHES + 1, END, 2).forEach((beat) => clap(beat, 0.42))
range(FLASHES + 0.5, END, 1).forEach((beat) => hat(beat, 0.2))
pump(range(FLASHES, END, 1), 0.55)

await save('year-burst', {
  drive: 0.66,
  fadeS: 0.5,
  echoBeats: 0.75,
  room: 0.65,
})
