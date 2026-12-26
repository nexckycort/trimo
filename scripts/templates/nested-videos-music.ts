import { createBand, range } from './band.ts'

const TURN = 4
const END = 47

const {
  clap,
  dust,
  hat,
  impact,
  kick,
  organ,
  pad,
  pump,
  riser,
  save,
  sub,
  voice,
} = createBand({ beatS: 1.97 / TURN, startS: 0.18, lengthS: 22.95, seed: 8 })

const CHORDS = [
  { notes: [54, 61, 64, 69], root: 30 },
  { notes: [54, 59, 64, 68], root: 30 },
  { notes: [57, 61, 64, 68], root: 33 },
  { notes: [59, 63, 66, 73], root: 35 },
]
const BAR = 8

const chordAt = (beat: number) =>
  CHORDS[Math.floor(beat / BAR) % CHORDS.length]!

dust(0.5)
impact(-0.3, 0.3)
range(0, END, BAR).forEach((beat) => {
  const { notes, root } = chordAt(beat)
  const beats = Math.min(BAR, END - beat)
  pad(beat, beats, notes, 0.66, (at) => 1300 + 2300 * at)
  sub(beat, beats - 0.1, root + 12, 0.3)
  sub(beat, beats - 0.1, root, 0.26)
  riser(beat + BAR - 2, 2, 0.32)
})

const kicks = range(0, END, 1).flatMap((beat) => {
  if (beat % BAR === 6) return [beat, beat + 0.5, beat + 0.75]
  if (beat % BAR === 7) return [beat + 0.25, beat + 0.75]
  return beat % 2 === 0 ? [beat] : []
})
kicks.forEach((beat) => kick(beat, 1.1))
range(1, END, 2).forEach((beat) => clap(beat, 0.62))
range(0.5, END, 1).forEach((beat) => hat(beat, 0.26))

const STEPS = [0, 1, 2, 3, 2, 1, 2, 3, 1, 2, 3, 2]
range(0, END, 0.5).forEach((beat, index) =>
  organ(
    beat,
    chordAt(beat).notes[STEPS[index % STEPS.length]!]! + 12,
    0.1 + 0.04 * Math.min(1, beat / 16),
    index % 2 ? 0.45 : -0.45
  )
)

const MELODY = [
  [2, 1, 73],
  [3, 2.5, 76],
  [10, 1, 71],
  [11, 2.5, 73],
  [18, 1, 76],
  [19, 2.5, 80],
  [26, 1, 78],
  [27, 3, 75],
] as const
range(0, END, BAR * CHORDS.length).forEach((phrase) =>
  MELODY.filter(([beat]) => phrase + beat < END).forEach(
    ([beat, beats, note]) => {
      voice(phrase + beat, beats, note, 0.42, -0.2)
      voice(phrase + beat, beats, note - 12, 0.24, 0.3)
    }
  )
)
pump(kicks, 0.65)

await save('nested-videos', {
  drive: 0.8,
  fadeS: 1.6,
  echoBeats: 0.75,
  room: 0.65,
})
