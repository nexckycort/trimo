import { $ } from 'bun'
import {
  createBus,
  createFilter,
  createNoise,
  echo,
  frequency,
  master,
  mix,
  play,
  reverb,
  toWav,
} from './synth.ts'

const OPENING_S = 0.3
const TURN_S = 1.4
const STEP_S = TURN_S / 9
const TURNS = 9
const lengthS = OPENING_S + TURN_S * TURNS
const keys = createBus(lengthS)
const low = createBus(lengthS)
const clicks = createBus(lengthS)
const noise = createNoise(26)

const CHORDS = [
  [50, 57, 62, 66, 69],
  [47, 54, 62, 66, 69],
  [43, 50, 59, 62, 66],
  [45, 52, 61, 64, 69],
  [50, 57, 62, 66, 73],
  [47, 54, 62, 66, 71],
  [43, 50, 59, 62, 69],
  [45, 52, 57, 64, 71],
  [50, 57, 62, 66, 74],
]
const PATTERN = [1, 2, 3, 4, 3, 2, 3, 4]

const pluck = (startS: number, note: number, gain: number, pan: number) =>
  play(keys, startS, 1.6, gain, pan, (time) => {
    const phase = 2 * Math.PI * frequency(note) * time
    const bell = Math.sin(phase * 2) * Math.exp(-time * 7) * 0.35
    return (
      (Math.sin(phase + bell) + 0.25 * Math.sin(phase * 3)) *
      Math.min(1, time * 300) *
      Math.exp(-time * 3.2)
    )
  })

const bass = (startS: number, note: number) =>
  play(low, startS, TURN_S, 0.42, 0, (time, progress) => {
    const phase = 2 * Math.PI * frequency(note - 12) * time
    return (
      (Math.sin(phase) + 0.3 * Math.sin(phase * 2)) *
      Math.min(1, time * 80) *
      (1 - progress) ** 0.7
    )
  })

const shutter = (startS: number, gain: number, pan: number) => {
  const filter = createFilter()
  play(clicks, startS, 0.07, gain, pan, (time) => {
    const second = time > 0.032 ? Math.exp(-(time - 0.032) * 160) * 0.7 : 0
    return filter(noise(), 3200, 0.6).band * (Math.exp(-time * 190) + second)
  })
}

const thump = (startS: number) =>
  play(low, startS, 0.3, 0.7, 0, (time) => {
    const phase = 48 * time + (70 / 30) * (1 - Math.exp(-30 * time))
    return Math.sin(2 * Math.PI * phase) * Math.exp(-time * 11)
  })

CHORDS.forEach((chord, turn) => {
  const startS = OPENING_S + turn * TURN_S
  bass(startS, chord[0]!)
  thump(startS)
  PATTERN.forEach((tone, step) => {
    const side = step % 2 === 0 ? -0.35 : 0.35
    pluck(startS + step * STEP_S, chord[tone]!, step === 0 ? 0.34 : 0.22, side)
    shutter(startS + step * STEP_S, step === 0 ? 0.55 : 0.3, side / 2)
  })
})
pluck(0, 69, 0.22, -0.2)
pluck(STEP_S, 74, 0.2, 0.2)

echo(keys, STEP_S * 3, 0.28)
const output = createBus(lengthS)
mix(output, keys, 1)
mix(output, reverb(keys), 0.3)
mix(output, low, 1)
mix(output, clicks, 0.8)
master(output, 1.35, 0.25)

const wav = `${process.env.TMPDIR ?? '/tmp'}/nested-photos-music.wav`
await Bun.write(wav, toWav(output))
await $`ffmpeg -loglevel error -y -i ${wav} -c:a aac -b:a 160k -movflags +faststart ${new URL('../../apps/mobile/assets/templates/nested-photos-music.m4a', import.meta.url).pathname}`
await $`rm ${wav}`
