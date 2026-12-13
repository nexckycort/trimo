import { expect, test } from 'bun:test'
import {
  addAudioClip,
  ENGINE_SCHEMA_VERSION,
  type EngineTimeline,
  insertClips,
  createProject,
  setAudioClipDuck,
  setAudioClipVoice,
  setVoiceActivity,
  toEngineTimeline,
} from '@trimo/core'
import { createOfflineMix } from './offline.ts'

const RATE = 48_000
const SECONDS = 6

const wav = (frame: (index: number) => number) => {
  const frames = RATE * SECONDS
  const bytes = new DataView(new ArrayBuffer(44 + frames * 2))
  const text = (offset: number, value: string) =>
    new TextEncoder()
      .encode(value)
      .forEach((byte, i) => bytes.setUint8(offset + i, byte))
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
  for (let i = 0; i < frames; i++)
    bytes.setInt16(44 + i * 2, Math.round(frame(i) * 32_767), true)
  return new Blob([bytes.buffer], { type: 'audio/wav' })
}

const sine = (hz: number, amplitude: number) => (i: number) =>
  amplitude * Math.sin((2 * Math.PI * hz * i) / RATE)

const asset = (id: string) => ({
  id,
  uri: `${id}.wav`,
  kind: 'audio' as const,
  durationUs: SECONDS * 1_000_000,
  width: 0,
  height: 0,
})

const rms = (samples: Float32Array, from: number, to: number) => {
  let sum = 0
  for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++)
    sum += samples[i]! ** 2
  return 10 * Math.log10(sum / ((to - from) * RATE))
}

const mixDown = async (
  timeline: EngineTimeline,
  sources: Record<string, Blob>
) => {
  const mix = createOfflineMix(
    timeline,
    sources,
    RATE,
    new AbortController().signal
  )
  const frames = RATE * SECONDS
  const left = new Float32Array(frames)
  const block = 1024
  const right = new Float32Array(block)
  for (let at = 0; at < frames; at += block) {
    const count = Math.min(block, frames - at)
    // oxlint-disable-next-line eslint/no-await-in-loop -- the offline mix reads blocks in order.
    await mix.read(at, left.subarray(at, at + count), right.subarray(0, count))
  }
  mix.close()
  return left
}

const timelineOf = (duck: boolean, cleanup = {}) => {
  const filler = insertClips(
    createProject({ id: 'p', name: 'p', now: 0 }),
    [
      {
        clipId: 'main',
        asset: {
          id: 'gap',
          uri: 'blank',
          kind: 'image',
          durationUs: 0,
          width: 16,
          height: 16,
        },
      },
    ],
    0
  )
  const long = {
    ...filler,
    clips: filler.clips.map((clip) => ({
      ...clip,
      outUs: SECONDS * 1_000_000,
    })),
  }
  const withAudio = addAudioClip(
    addAudioClip(long, asset('music'), 'music', 0),
    asset('voice'),
    'voice',
    0
  )
  const voiced = setVoiceActivity(
    setAudioClipVoice(withAudio, 'voice', true),
    'voice',
    {
      fromUs: 0,
      toUs: SECONDS * 1_000_000,
      ranges: [{ startUs: 2_000_000, endUs: 4_000_000 }],
    }
  )
  const project = duck
    ? setAudioClipDuck(voiced, 'music', {
        amountDb: 12,
        attackUs: 100_000,
        releaseUs: 200_000,
      })
    : voiced
  return toEngineTimeline({
    ...project,
    audioClips: project.audioClips.map((clip) =>
      clip.id === 'voice' ? { ...clip, volume: 0.001, ...cleanup } : clip
    ),
  })
}

const sources = () => ({
  'music.wav': wav(sine(220, 0.3)),
  'voice.wav': wav(sine(900, 0.2)),
})

test('exports the same schema version the engine speaks', () => {
  expect(timelineOf(true).schemaVersion).toBe(ENGINE_SCHEMA_VERSION)
})

test('the offline mix lowers the music by the duck amount only under the voice', async () => {
  const plain = await mixDown(timelineOf(false), sources())
  const ducked = await mixDown(timelineOf(true), sources())
  expect(rms(ducked, 2.3, 3.7) - rms(plain, 2.3, 3.7)).toBeCloseTo(-12, 0)
  expect(rms(ducked, 0.2, 1.7) - rms(plain, 0.2, 1.7)).toBeCloseTo(0, 1)
  expect(rms(ducked, 4.5, 5.9) - rms(plain, 4.5, 5.9)).toBeCloseTo(0, 1)
}, 60_000)

test('noise reduction in the offline mix quiets a steady hiss', async () => {
  let seed = 3
  const random = () =>
    ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
  const hiss = wav(() => 0.01 * random())
  const base = timelineOf(false)
  const cleaned = {
    ...base,
    audio: base.audio.map((clip) => ({
      ...clip,
      noiseReduction: clip.id === 'music' ? 1 : 0,
    })),
  }
  const raw = await mixDown(
    { ...base, audio: base.audio.filter((clip) => clip.id === 'music') },
    { 'music.wav': hiss }
  )
  const quiet = await mixDown(
    { ...cleaned, audio: cleaned.audio.filter((clip) => clip.id === 'music') },
    { 'music.wav': hiss }
  )
  expect(rms(raw, 2, 5) - rms(quiet, 2, 5)).toBeGreaterThan(15)
}, 60_000)
