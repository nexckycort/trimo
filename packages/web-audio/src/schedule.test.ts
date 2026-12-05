import { expect, test } from 'bun:test'
import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import { audioSchedule, sourceTimeUs } from './schedule.ts'

test('schedules trimmed source time at speed and uses preview URI overrides', () => {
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
  const timeline = toEngineTimeline({
    ...project,
    clips: project.clips.map((clip) => ({
      ...clip,
      inUs: 1_000_000,
      speed: 2,
    })),
  })
  const [span] = audioSchedule(timeline, 48_000, { '/a.mp4': '/proxy.mp4' })
  expect(span).toMatchObject({
    uri: '/proxy.mp4',
    start: 0,
    end: 48_000,
    speed: 2,
  })
  if (!span) throw new Error('Missing span')
  expect(sourceTimeUs(span, 12_000, 48_000)).toBe(1_500_000)
  expect(
    audioSchedule(
      toEngineTimeline({ ...project, mainTrackMuted: true }),
      48_000
    )
  ).toEqual([])
})
