import { describe, expect, test } from 'bun:test'
import { setBackground } from './canvas.ts'
import { insertFreezeFrame, setClipSpeed } from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { setClipCrop } from './framing.ts'
import {
  addKeyframe,
  clipTransformAt,
  removeKeyframe,
  setClipTransformAt,
  setKeyframeEasing,
} from './keyframes.ts'
import type { Keyframe, Project, Transform } from './project.ts'
import { layoutClips, splitClip, trimClip } from './timeline.ts'

type Case = {
  name: string
  startUs: number
  transform: Transform
  keyframes: Keyframe[]
  samples: { timeUs: number; expected: Transform }[]
}

const cases: Case[] = await Bun.file(
  new URL('../fixtures/keyframes/cases.json', import.meta.url)
).json()

const FIELDS = ['x', 'y', 'scale', 'rotation', 'opacity'] as const

const second = { kind: 'clip', id: 'clip-b' } as const

const twoClips = () =>
  projectWith(videoAsset('a', 2_000_000), videoAsset('b', 4_000_000))

const animated = () =>
  setClipTransformAt(
    addKeyframe(twoClips(), second, 2_000_000),
    'clip-b',
    4_000_000,
    { scale: 2, x: 0.25 }
  )

const placed = (project: Project, clipId = 'clip-b') => {
  const found = layoutClips(project.clips).find((clip) => clip.id === clipId)
  if (!found) throw new Error(`The project has no ${clipId}`)
  return found
}

const offsets = (project: Project, clipId = 'clip-b') =>
  placed(project, clipId).keyframes.map((keyframe) => keyframe.offsetUs)

describe('clipTransformAt', () => {
  cases.forEach((fixture) => {
    test(`matches the shared case: ${fixture.name}`, () => {
      const clip = {
        ...placed(twoClips()),
        startUs: fixture.startUs,
        transform: fixture.transform,
        keyframes: fixture.keyframes,
      }
      fixture.samples.forEach((sample) => {
        const actual = clipTransformAt(clip, sample.timeUs)
        FIELDS.forEach((field) => {
          expect(actual[field]).toBeCloseTo(sample.expected[field], 9)
        })
      })
    })
  })
})

describe('main clip keyframes', () => {
  test('offsets are relative to where the clip starts on the timeline', () => {
    const project = animated()

    expect(offsets(project)).toEqual([0, 2_000_000])
    expect(clipTransformAt(placed(project), 3_000_000)).toEqual({
      x: 0.375,
      y: 0.5,
      scale: 1.5,
      rotation: 0,
      opacity: 1,
    })
  })

  test('cannot be added outside the clip', () => {
    const project = twoClips()

    expect(addKeyframe(project, second, 1_000_000)).toBe(project)
    expect(addKeyframe(project, second, 7_000_000)).toBe(project)
  })

  test('without keyframes the static transform changes', () => {
    const project = setClipTransformAt(twoClips(), 'clip-b', 3_000_000, {
      rotation: 45,
    })

    expect(placed(project).transform.rotation).toBe(45)
    expect(placed(project).keyframes).toEqual([])
  })

  test('removing the last one keeps its transform', () => {
    const project = removeKeyframe(
      removeKeyframe(animated(), second, 2_000_000),
      second,
      4_000_000
    )

    expect(placed(project).keyframes).toEqual([])
    expect(placed(project).transform.scale).toBe(2)
  })

  test('the easing changes on the keyframe under the time', () => {
    const project = setKeyframeEasing(
      animated(),
      second,
      2_000_000,
      'easeInOut'
    )

    expect(
      placed(project).keyframes.map((keyframe) => keyframe.easing)
    ).toEqual(['easeInOut', 'linear'])
  })

  test('splitting keeps the animation where it was on the timeline', () => {
    const project = splitClip(animated(), 3_000_000, 'clip-c')

    expect(offsets(project)).toEqual([0, 2_000_000])
    expect(offsets(project, 'clip-c')).toEqual([-1_000_000, 1_000_000])
    expect(clipTransformAt(placed(project, 'clip-c'), 3_000_000)).toEqual(
      clipTransformAt(placed(animated()), 3_000_000)
    )
  })

  test('trimming the start keeps the keyframes on the same frames', () => {
    const project = trimClip(animated(), 'clip-b', 'start', 500_000)

    expect(offsets(project)).toEqual([-500_000, 1_500_000])
  })

  test('trimming the end shortens the clip without shifting keyframes', () => {
    const original = animated()
    const trimmed = trimClip(original, 'clip-b', 'end', -500_000)
    expect(placed(trimmed).outUs).toBe(3_500_000)
    expect(offsets(trimmed)).toEqual(offsets(original))
  })

  test('changing the speed keeps the keyframes on the same frames', () => {
    const project = setClipSpeed(animated(), 'clip-b', 2)

    expect(offsets(project)).toEqual([0, 1_000_000])
  })

  test('a freeze frame holds the transform at the frozen time', () => {
    const project = insertFreezeFrame(
      animated(),
      3_000_000,
      imageAsset('frozen'),
      { clipId: 'freeze', splitId: 'clip-c' }
    )
    const freeze = placed(project, 'freeze')

    expect(freeze.keyframes).toEqual([])
    expect(freeze.transform).toEqual(
      clipTransformAt(placed(animated()), 3_000_000)
    )
  })
})

describe('the engine timeline', () => {
  test('carries the background and each clip framing', () => {
    const project = setBackground(
      setClipCrop(animated(), 'clip-b', {
        left: 0.1,
        top: 0,
        right: 0,
        bottom: 0.2,
      }),
      { kind: 'blur', amount: 0.6 }
    )
    const timeline = toEngineTimeline(project)
    const segment = timeline.segments[1]

    expect(timeline.background).toEqual({ kind: 'blur', amount: 0.6 })
    expect(segment?.crop).toEqual({ left: 0.1, top: 0, right: 0, bottom: 0.2 })
    expect(segment?.keyframes).toBe(placed(project).keyframes)
    expect([segment?.width, segment?.height]).toEqual([1920, 1080])
  })
})
