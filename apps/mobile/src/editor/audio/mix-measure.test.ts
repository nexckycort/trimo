import { expect, test } from 'bun:test'
import {
  addAudioClip,
  addText,
  createLoudnessMeter,
  createLoudRegions,
  createProject,
  insertClips,
  moveText,
  setAudioClipDuck,
  setAudioClipFades,
  setAudioClipVoice,
  setAudioClipVolume,
  setAudioTrackMuted,
  setClipFilter,
  setVoiceActivity,
  trimAudioClip,
} from '@trimo/core'
import {
  estimateMix,
  hasAudibleSource,
  MIX_RATE,
  mixKey,
  mixTimeline,
  toMixCheck,
} from './mix-measure'

const HOP = MIX_RATE / 10

test('the regions read from the native momentary power equal the web meter on the same signal', () => {
  const seconds = 6
  const stereo = Float32Array.from(
    { length: seconds * MIX_RATE * 2 },
    (_, i) => {
      const at = (i >> 1) / MIX_RATE
      const amplitude =
        at > 4.05 && at < 4.4 ? 0.5 : at > 1.2 && at < 1.6 ? 0.2 : 0.02
      return amplitude * Math.sin(2 * Math.PI * 440 * at)
    }
  )
  const expected = createLoudRegions(MIX_RATE)
  const momentary = Array.from({ length: seconds * 10 }, () => 0)
  const meter = createLoudnessMeter(2, MIX_RATE, (lufs, endFrame) => {
    expected.add(lufs, endFrame)
    momentary[endFrame / HOP - 1] = 10 ** ((lufs + 0.691) / 10)
  })
  meter.add(stereo)
  const reading = meter.finish()
  const mix = toMixCheck({ ...reading, momentary })
  const regions = expected.finish()
  expect(regions.length).toBeGreaterThan(2)
  expect(mix.loudRegions.map((region) => region.startUs)).toEqual(
    regions.map((region) => region.startUs)
  )
  expect(mix.loudRegions.map((region) => region.loudestAtUs)).toEqual(
    regions.map((region) => region.loudestAtUs)
  )
  mix.loudRegions.forEach((region, index) =>
    expect(region.momentaryLufs).toBeCloseTo(
      regions[index]?.momentaryLufs ?? Number.NaN,
      9
    )
  )
  expect(mix.integratedLufs).toBe(reading.integratedLufs)
  expect(mix.loudnessRangeLu).toBe(reading.loudnessRangeLu)
})

test('a gated momentary reading makes no region', () => {
  const mix = toMixCheck({
    integratedLufs: null,
    truePeakDbtp: null,
    loudnessRangeLu: null,
    momentary: [0, 0, 0, 0],
  })
  expect(mix.loudRegions).toEqual([])
})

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
const asset = (id: string) => ({
  id,
  uri: `file:///media/${id}.wav`,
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

const keyOf = (project: typeof base) => mixKey(mixTimeline(project, {}))

test('only edits that change the mix affect its key', () => {
  const picture = insertClips(
    voiced,
    [
      {
        clipId: 'video',
        asset: {
          ...asset('movie'),
          kind: 'video',
          uri: 'file:///media/movie.mp4',
          durationUs: 8_000_000,
          width: 640,
          height: 360,
        },
      },
    ],
    0
  )
  const title = addText(picture, 'title', 0, 'Title')
  const key = keyOf(picture)
  expect(keyOf(moveText(title, 'title', 500_000))).toBe(key)
  expect(keyOf(setClipFilter(title, 'video', 'mono'))).toBe(key)
  expect(keyOf(setAudioClipVolume(title, 'm', 0.5))).not.toBe(key)
  expect(
    keyOf(setAudioClipFades(title, 'm', { fadeInUs: 500_000, fadeOutUs: 0 }))
  ).not.toBe(key)
  expect(keyOf(trimAudioClip(title, 'm', 'start', 100_000))).not.toBe(key)
  expect(keyOf(setAudioTrackMuted(title, 0, true))).not.toBe(key)
  expect(keyOf(ducked)).not.toBe(keyOf(voiced))
})

test('a mix is audible only while a source can be heard', () => {
  expect(hasAudibleSource(mixTimeline(base, {}))).toBe(true)
  const silent = setAudioClipVolume(setAudioClipVolume(base, 'm', 0), 'v', 0)
  expect(hasAudibleSource(mixTimeline(silent, {}))).toBe(false)
  expect(
    hasAudibleSource(
      mixTimeline(createProject({ id: 'p', name: 'p', now: 0 }), {})
    )
  ).toBe(false)
})
