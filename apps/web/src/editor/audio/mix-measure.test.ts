import { expect, test } from 'bun:test'
import {
  addAudioClip,
  addText,
  insertClips,
  moveText,
  setAudioClipVolume,
  setAudioTrackMuted,
  setClipFilter,
  trimAudioClip,
  createProject,
  setAudioClipDuck,
  setAudioClipVoice,
  setVoiceActivity,
  type Project,
} from '@trimo/core'
import { meterMix, createOfflineMix, framesAt } from '@trimo/web-engine/audio'
import { estimateMix, MIX_RATE } from './mix-measure'
import { mixPlan } from './mix-source-plan'

test('normalization is the export gain with true-peak headroom, not a promise of hitting the target', () => {
  const mix = { integratedLufs: -20, truePeakDbtp: -3, loudnessRangeLu: null }
  expect(estimateMix(mix, 'streaming')).toEqual({
    integratedLufs: -18,
    truePeakDbtp: -1,
    gainDb: 2,
    limitedByPeak: true,
  })
  expect(estimateMix(mix, 'broadcast')).toEqual({
    integratedLufs: -23,
    truePeakDbtp: -6,
    gainDb: -3,
    limitedByPeak: false,
  })
  expect(estimateMix(mix, 'off').gainDb).toBe(0)
})

const secs = 3
const wav = (hz: number, amplitude: number) => {
  const frames = secs * MIX_RATE
  const bytes = new DataView(new ArrayBuffer(44 + frames * 2))
  const id = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      bytes.setUint8(offset + i, text.charCodeAt(i))
  }
  id(0, 'RIFF')
  bytes.setUint32(4, 36 + frames * 2, true)
  id(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, MIX_RATE, true)
  bytes.setUint32(28, MIX_RATE * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  id(36, 'data')
  bytes.setUint32(40, frames * 2, true)
  for (let i = 0; i < frames; i++)
    bytes.setInt16(
      44 + i * 2,
      Math.round(
        32_767 * amplitude * Math.sin((2 * Math.PI * hz * i) / MIX_RATE)
      ),
      true
    )
  return new Blob([bytes.buffer], { type: 'audio/wav' })
}

const asset = (id: string) => ({
  id,
  uri: id + '.wav',
  kind: 'audio' as const,
  durationUs: secs * 1_000_000,
  width: 0,
  height: 0,
})

const base = addAudioClip(
  addAudioClip(
    createProject({ id: 'p', name: 'p', now: 0 }),
    asset('music'),
    'm',
    0
  ),
  asset('voice'),
  'v',
  0
)
const voiced = setVoiceActivity(setAudioClipVoice(base, 'v', true), 'voice', {
  fromUs: 0,
  toUs: secs * 1_000_000,
  ranges: [{ startUs: 0, endUs: secs * 1_000_000 }],
})
const ducked = setAudioClipDuck(voiced, 'm', {
  amountDb: 12,
  attackUs: 100_000,
  releaseUs: 250_000,
})

test('only edits that change the mix affect its key', () => {
  const picture = insertClips(
    voiced,
    [
      {
        clipId: 'video',
        asset: {
          ...asset('movie'),
          kind: 'video',
          uri: 'movie.mp4',
          durationUs: 8_000_000,
          width: 640,
          height: 360,
        },
      },
    ],
    0
  )
  const title = addText(picture, 'title', 0, 'Title')
  const key = mixPlan(picture).key
  expect(mixPlan(moveText(title, 'title', 500_000)).key).toBe(key)
  expect(mixPlan(setClipFilter(title, 'video', 'mono')).key).toBe(key)
  expect(mixPlan(setAudioClipVolume(title, 'm', 0.5)).key).not.toBe(key)
  expect(mixPlan(trimAudioClip(title, 'm', 'start', 100_000)).key).not.toBe(key)
  expect(mixPlan(setAudioTrackMuted(title, 0, true)).key).not.toBe(key)
  expect(mixPlan(ducked).key).not.toBe(mixPlan(voiced).key)
})

test('the production mix reader honors ducking before measuring the timeline', async () => {
  const sources = { 'music.wav': wav(320, 0.3), 'voice.wav': wav(920, 0.001) }
  const measured = async (project: Project) => {
    const plan = mixPlan(project)
    expect(plan.uris).toEqual(['music.wav', 'voice.wav'])
    const signal = new AbortController().signal
    const mix = createOfflineMix(plan.timeline, sources, MIX_RATE, signal)
    try {
      return await meterMix(
        mix.read.bind(mix),
        framesAt(plan.timeline.durationUs, MIX_RATE),
        MIX_RATE
      )
    } finally {
      mix.close()
    }
  }
  const cmp = (await measured(voiced)).integratedLufs
  const reduced = (await measured(ducked)).integratedLufs
  expect(cmp).not.toBeNull()
  expect(reduced).not.toBeNull()
  expect(reduced! - cmp!).toBeCloseTo(-12, 1)
})
