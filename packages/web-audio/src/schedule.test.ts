import { expect, test } from 'bun:test'
import {
  addAudioClip,
  createProject,
  insertClips,
  setAudioClipSpeed,
  toEngineTimeline,
} from '@trimo/core'
import {
  audioSchedule,
  reuseLanes,
  sourceFrame,
  type AudioSpan,
} from './schedule.ts'

test('maps output frames to contiguous source frames at speed on the preview URI', () => {
  const base = createProject({ id: 'audio', name: 'Schedule', now: 0 })
  const project = insertClips(
    base,
    [
      {
        clipId: 'clip',
        asset: {
          id: 'a',
          kind: 'video',
          uri: '/a.mp4',
          durationUs: 3_000_000,
          width: 720,
          height: 480,
        },
      },
    ],
    0
  )
  const timeline = toEngineTimeline(
    {
      ...project,
      clips: project.clips.map((clip) => ({
        ...clip,
        inUs: 1_000_000,
        speed: 2,
      })),
    },
    { a: '/proxy.mp4' }
  )
  const [span] = audioSchedule(timeline, 48_000)
  expect(span).toMatchObject({
    uri: '/proxy.mp4',
    start: 0,
    end: 48_000,
    speed: 2,
  })
  if (!span) throw new Error('Missing span')
  expect(sourceFrame(span, 12_000, 48_000)).toBe(72_000)
  expect(
    Array.from(
      { length: 4 },
      (_, block) =>
        sourceFrame({ ...span, inUs: 10_427, speed: 1 }, block * 1024, 48_000) -
        block * 1024
    )
  ).toEqual([500, 500, 500, 500])
  expect(
    audioSchedule(
      toEngineTimeline({ ...project, mainTrackMuted: true }),
      48_000
    )
  ).toEqual([])
})

test('a sped audio clip is heard for its sped length from the right source', () => {
  const video = insertClips(
    createProject({ id: 'audio', name: 'Schedule', now: 0 }),
    [
      {
        clipId: 'clip',
        asset: {
          id: 'a',
          kind: 'image',
          uri: '/a.jpg',
          durationUs: 0,
          width: 720,
          height: 480,
        },
      },
    ],
    0
  )
  const music = setAudioClipSpeed(
    addAudioClip(
      video,
      {
        id: 'song',
        kind: 'audio',
        uri: '/song.m4a',
        durationUs: 4_000_000,
        width: 0,
        height: 0,
      },
      'music',
      0
    ),
    'music',
    2
  )
  const [span] = audioSchedule(toEngineTimeline(music), 48_000)

  expect(span).toMatchObject({ start: 0, end: 96_000, speed: 2 })
  if (!span) throw new Error('Missing span')
  expect(sourceFrame(span, 48_000, 48_000)).toBe(96_000)
})

const RATE = 48_000
const span = (overrides: Partial<AudioSpan>): AudioSpan => ({
  uri: '/a.mp4',
  inUs: 0,
  outUs: 4_000_000,
  speed: 1,
  start: 0,
  end: 4 * RATE,
  gain: 1,
  fadeIn: 0,
  fadeOut: 0,
  crossIn: 0,
  crossOut: 0,
  ...overrides,
})

test('a split under the playhead keeps the playing ring for the half that plays', () => {
  const whole = span({})
  const head = span({ outUs: 2_000_000, end: 2 * RATE })
  const tail = span({ inUs: 2_000_000, start: 2 * RATE })
  expect(reuseLanes([whole], [head, tail], 3 * RATE, RATE, new Set())).toEqual([
    -1, 0,
  ])
  expect(reuseLanes([whole], [head, tail], RATE, RATE, new Set())).toEqual([
    0, -1,
  ])
})

test('gain, fade and end trims keep the ring, while moved or replaced sources do not', () => {
  const music = span({ uri: '/music.m4a', start: RATE, end: 3 * RATE })
  const voice = span({})
  const louder = { ...voice, gain: 0.5, fadeOut: 4_800, end: 3 * RATE }
  expect(
    reuseLanes([voice, music], [music, louder], 0, RATE, new Set())
  ).toEqual([1, 0])
  const shifted = { ...music, start: 2 * RATE, end: 4 * RATE }
  expect(reuseLanes([music], [shifted], 0, RATE, new Set())).toEqual([-1])
  expect(reuseLanes([voice], [voice], RATE, RATE, new Set(['/a.mp4']))).toEqual(
    [-1]
  )
  expect(
    reuseLanes([voice], [{ ...voice, speed: 2 }], RATE, RATE, new Set())
  ).toEqual([-1])
})

test('a lane that already ended is never inherited', () => {
  const early = span({ end: RATE })
  expect(reuseLanes([early], [early], 2 * RATE, RATE, new Set())).toEqual([-1])
})
