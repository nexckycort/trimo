import { expect, test } from 'bun:test'
import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import { audioSchedule, sourceFrame } from './schedule.ts'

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
