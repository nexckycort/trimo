import { createBand, range } from './band.ts'

const TURN = 3
const TURNS = 19
const END = TURN * TURNS
const PHRASE = 24

const {
  bell,
  clap,
  hat,
  impact,
  kick,
  pad,
  pump,
  riser,
  save,
  shutter,
  sub,
  voice,
} = createBand({ beatS: 1.4 / TURN, startS: 0.3, lengthS: 26.9, seed: 12 })

const CHORDS = [
  { notes: [57, 60, 64, 71], root: 33 },
  { notes: [57, 60, 65, 67], root: 29 },
  { notes: [55, 60, 64, 71], root: 36 },
  { notes: [55, 59, 62, 69], root: 31 },
]

const chordAt = (beat: number) => CHORDS[Math.floor(beat / 6) % CHORDS.length]!

impact(-0.6, 0.35)
range(0, END, 6).forEach((beat) => {
  const { notes, root } = chordAt(beat)
  const beats = Math.min(6, END - beat)
  pad(beat, beats, notes, 0.5, (at) => 1700 + 1600 * Math.sin(Math.PI * at))
  sub(beat, beats - 0.1, root + 12, 0.3)
  sub(beat, beats - 0.1, root, 0.24)
})
range(0, END, TURN).forEach((beat, turn) => {
  shutter(beat, 0.5, turn % 2 ? 0.3 : -0.3)
  bell(beat, 2, chordAt(beat).notes[3]! + 12, 0.2, turn % 2 ? 0.35 : -0.35)
})

const kicks = range(0, END, 1).flatMap((beat) => {
  if (beat % 12 === 10) return [beat, beat + 0.5, beat + 1.25, beat + 1.5]
  return beat % 2 === 0 ? [beat] : []
})
kicks.forEach((beat) => kick(beat, 1.15))
range(1, END, 2).forEach((beat) => clap(beat, 0.62))
range(0.5, END, 1).forEach((beat) => hat(beat, 0.3))
range(PHRASE, END, 0.25).forEach((beat) => hat(beat, 0.06, 90))

const PLUCKS = [0, 2, 1, 3, 2, 1, 3, 2]
range(0, END, 0.75).forEach((beat, index) =>
  bell(
    beat,
    0.5,
    chordAt(beat).notes[PLUCKS[index % PLUCKS.length]!]! + 12,
    beat < 12 ? 0.08 : 0.13,
    index % 2 ? 0.5 : -0.5
  )
)

const MELODY = [
  [0, 1.5, 76],
  [1.5, 1, 74],
  [3, 2.5, 72],
  [6, 1.5, 72],
  [7.5, 1, 74],
  [9, 2.5, 69],
  [12, 1.5, 76],
  [13.5, 1, 79],
  [15, 2.5, 74],
  [18, 1.5, 71],
  [19.5, 1, 74],
  [21, 2.5, 67],
] as const
range(0, END, PHRASE).forEach((phrase) =>
  MELODY.filter(([beat]) => phrase + beat < END).forEach(
    ([beat, beats, note]) => voice(phrase + beat, beats, note, 0.5, 0.1)
  )
)
range(9, END, PHRASE).forEach((beat) => riser(beat, 3, 0.3))
pump(kicks, 0.6)

await save('nested-photos', {
  drive: 0.78,
  fadeS: 1.4,
  echoBeats: 0.75,
  room: 0.55,
})
