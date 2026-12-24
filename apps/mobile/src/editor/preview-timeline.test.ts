import { expect, test } from 'bun:test'
import {
  createProject,
  DEFAULT_MASK,
  deleteClip,
  type EngineSegment,
  engineMask,
  insertClips,
  splitClip,
  toEngineTimeline,
} from '@trimo/core'
import { previewTimeline } from './preview-timeline'

const project = insertClips(
  createProject({ id: 'p', name: 'Test', now: 0 }),
  [
    {
      clipId: 'first',
      asset: {
        id: 'a',
        uri: 'file:///a.mp4',
        kind: 'video',
        durationUs: 6_000_000,
        width: 1920,
        height: 1080,
      },
    },
  ],
  0
)
const split = splitClip(project, 2_000_000, 'middle')
const three = splitClip(split, 4_000_000, 'last')
const timeline = toEngineTimeline(split)

test('a plain split keeps the preview while export keeps every cut', () => {
  const original = toEngineTimeline(project)
  expect(JSON.stringify(previewTimeline(timeline))).toBe(
    JSON.stringify(original)
  )
  const exported = toEngineTimeline(three)
  expect(previewTimeline(exported)).toEqual(original)
  expect(exported.segments).toHaveLength(3)
})

test('deleting the middle keeps the source discontinuity', () => {
  const cut = toEngineTimeline(deleteClip(three, 'middle'))
  expect(previewTimeline(cut)).toBe(cut)
})

test('independent edits on either side restore separate preview segments', () => {
  const changes: Partial<EngineSegment>[] = [
    { volume: 0 },
    { flipX: true },
    { speed: 2 },
    { fadeInUs: 100_000 },
    { noiseReduction: 1 },
    { uri: 'file:///b.mp4' },
    { mask: engineMask(DEFAULT_MASK, { width: 1920, height: 1080 }) },
    { transition: { kind: 'dissolve', durationUs: 200_000 } },
  ]
  for (const change of changes) {
    for (const target of timeline.segments) {
      const edited = {
        ...timeline,
        segments: timeline.segments.map((part) =>
          part === target ? { ...part, ...change } : part
        ),
      }
      expect(previewTimeline(edited)).toBe(edited)
    }
  }
})
