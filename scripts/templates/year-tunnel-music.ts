import { createBand, range } from './band.ts'

const NEW_YEAR = 18
const END = 21.1

const { bell, dust, drum, impact, organ, pad, riser, save, sub, voice } =
  createBand({
    beatS: 0.636,
    startS: 0.6,
    lengthS: 14,
    seed: 27,
  })

const CHORDS = [
  { at: -1, beats: 4, notes: [55, 58, 62, 67], root: 31 },
  { at: 3, beats: 3, notes: [55, 58, 63, 67], root: 27 },
  { at: 6, beats: 3, notes: [53, 58, 62, 65], root: 34 },
  { at: 9, beats: 3, notes: [53, 57, 60, 65], root: 29 },
  { at: 12, beats: 3, notes: [55, 58, 62, 67], root: 31 },
  { at: 15, beats: 1.5, notes: [55, 58, 63, 67], root: 27 },
  { at: 16.5, beats: 1.5, notes: [57, 60, 65, 72], root: 29 },
  {
    at: NEW_YEAR,
    beats: END - NEW_YEAR,
    notes: [58, 62, 65, 70, 74],
    root: 34,
  },
]
const chordAt = (beat: number) =>
  CHORDS.findLast(({ at }) => at <= beat + 1e-6)!
const rise = (beat: number) => Math.min(1, Math.max(0, beat / NEW_YEAR))

dust(0.25)
CHORDS.forEach(({ at, beats, notes, root }) => {
  pad(
    at,
    beats + 0.2,
    notes,
    0.5 + 0.35 * rise(at),
    () => 900 + 2600 * rise(at) ** 2
  )
  sub(at, beats, root + 12, 0.24 + 0.1 * rise(at))
  sub(at, beats, root, 0.2)
})

const STEPS = [0, 2, 3, 1, 3, 2, 0, 3, 2]
range(0, NEW_YEAR, 1 / 3).forEach((beat, index) => {
  const { notes } = chordAt(beat)
  const note = notes[STEPS[index % STEPS.length]!]! + 12
  organ(beat, note, 0.16 + 0.16 * rise(beat), index % 2 ? 0.5 : -0.5)
  if (beat >= 6)
    organ(beat, note + 12, 0.1 * rise(beat), index % 2 ? -0.5 : 0.5)
})
range(6, 15, 1).forEach((beat) => drum(beat, 0.25 + 0.4 * rise(beat)))
range(15, NEW_YEAR, 1 / 3).forEach((beat) =>
  drum(beat, 0.2 + (beat - 15) * 0.14, 78)
)
;[
  [6, 3, 70],
  [9, 3, 72],
  [12, 3, 74],
  [15, 1.5, 75],
  [16.5, 1.5, 77],
  [NEW_YEAR, 3, 82],
].forEach(([beat, beats, note]) =>
  voice(beat!, beats!, note!, 0.4 + 0.1 * rise(beat!))
)

riser(14, 4, 0.9)
impact(NEW_YEAR, 0.95)
drum(NEW_YEAR, 0.9, 50)
;[82, 86, 89, 94].forEach((note, index) =>
  bell(NEW_YEAR + index / 3, 2, note, 0.26, index % 2 ? 0.4 : -0.4)
)

await save('year-tunnel', {
  drive: 0.62,
  fadeS: 0.9,
  echoBeats: 2 / 3,
  room: 0.8,
})
