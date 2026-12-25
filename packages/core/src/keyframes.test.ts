import { describe, expect, test } from 'bun:test'
import {
  imageAsset,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { commit, createHistory, undo } from './history.ts'
import {
  addKeyframe,
  easeProgress,
  evaluateTextPlacement,
  evaluateTransform,
  KEYFRAME_SNAP_US,
  keyframeAt,
  removeKeyframe,
  setKeyframeEasing,
  setTransformAt,
  writeTransformAt,
} from './keyframes.ts'
import {
  addOverlay,
  DEFAULT_TRANSFORM,
  moveOverlay,
  setOverlayTransform,
  trimOverlay,
} from './overlays.ts'
import {
  EASINGS,
  type Keyframe,
  type Overlay,
  type Project,
  type Transform,
} from './project.ts'
import { setTextPlacementAt } from './text-placement.ts'
import { moveText, trimText } from './text.ts'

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

const TRANSFORM_FIELDS = ['x', 'y', 'scale', 'rotation', 'opacity'] as const

const overlayTarget = { kind: 'overlay', id: 'o1' } as const
const textTarget = { kind: 'text', id: 't1' } as const

const withPhoto = () =>
  addOverlay(
    projectWith(videoAsset('a', 10_000_000)),
    imageAsset('photo'),
    'o1',
    1_000_000
  )

const withText = (): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  texts: [textOverlay('t1', 1_000_000, 4_000_000)],
})

const overlay = (project: Project) => {
  const found = project.overlays.at(0)
  if (!found) throw new Error('The project has no overlay')
  return found
}

const text = (project: Project) => {
  const found = project.texts.at(0)
  if (!found) throw new Error('The project has no text')
  return found
}

const animated = () => {
  const start = addKeyframe(withPhoto(), overlayTarget, 1_000_000)
  return setTransformAt(start, 'o1', 3_000_000, { x: 0.9, scale: 1 })
}

describe('evaluateTransform', () => {
  cases.forEach((fixture) => {
    test(fixture.name, () => {
      const item: Overlay = {
        id: 'o',
        assetId: 'a',
        startUs: fixture.startUs,
        inUs: 0,
        outUs: 5_000_000,
        transform: fixture.transform,
        keyframes: fixture.keyframes,
        volume: 1,
      }
      fixture.samples.forEach((sample) => {
        const actual = evaluateTransform(item, sample.timeUs)
        TRANSFORM_FIELDS.forEach((field) => {
          expect(actual[field]).toBeCloseTo(sample.expected[field], 9)
        })
      })
    })
  })
})

describe('writeTransformAt', () => {
  test('writes every case into one reused transform', () => {
    const out = { ...DEFAULT_TRANSFORM }
    cases.forEach((fixture) => {
      fixture.samples.forEach((sample) => {
        const actual = writeTransformAt(
          fixture,
          sample.timeUs - fixture.startUs,
          out
        )
        expect(actual).toBe(out)
        TRANSFORM_FIELDS.forEach((field) => {
          expect(out[field]).toBeCloseTo(sample.expected[field], 9)
        })
      })
    })
  })
})

describe('evaluateTextPlacement', () => {
  test('uses the text fields without keyframes', () => {
    expect(evaluateTextPlacement(text(withText()), 2_000_000)).toEqual({
      x: 0.5,
      y: 0.5,
      size: 0.06,
    })
  })

  test('interpolates position and size between keyframes', () => {
    const start = addKeyframe(withText(), textTarget, 1_000_000)
    const project = setTextPlacementAt(start, 't1', 3_000_000, {
      x: 0.9,
      size: 0.1,
    })

    const middle = evaluateTextPlacement(text(project), 2_000_000)

    expect(middle.x).toBeCloseTo(0.7, 9)
    expect(middle.y).toBeCloseTo(0.5, 9)
    expect(middle.size).toBeCloseTo(0.08, 9)
  })
})

describe('keyframeAt', () => {
  test('finds the nearest keyframe within the tolerance', () => {
    const item = overlay(animated())

    expect(keyframeAt(item, 3_000_000 + KEYFRAME_SNAP_US)?.offsetUs).toBe(
      2_000_000
    )
    expect(keyframeAt(item, 3_000_000 + KEYFRAME_SNAP_US + 1)).toBeUndefined()
    expect(keyframeAt(item, 1_010_000, 0)).toBeUndefined()
  })
})

describe('addKeyframe', () => {
  test('the first keyframe captures the static transform', () => {
    const project = addKeyframe(withPhoto(), overlayTarget, 2_000_000)

    expect(overlay(project).keyframes).toEqual([
      { offsetUs: 1_000_000, transform: DEFAULT_TRANSFORM, easing: 'linear' },
    ])
  })

  test('a keyframe between two others captures the interpolated transform', () => {
    const project = addKeyframe(animated(), overlayTarget, 2_000_000)

    expect(overlay(project).keyframes.map((key) => key.offsetUs)).toEqual([
      0, 1_000_000, 2_000_000,
    ])
    expect(overlay(project).keyframes.at(1)?.transform.x).toBeCloseTo(0.7, 9)
  })

  test('does nothing outside the item or on an existing keyframe', () => {
    const project = animated()

    expect(addKeyframe(project, overlayTarget, 500_000)).toBe(project)
    expect(addKeyframe(project, overlayTarget, 3_010_000)).toBe(project)
    expect(addKeyframe(project, { kind: 'overlay', id: 'x' }, 2e6)).toBe(
      project
    )
  })

  test('texts capture their position and size', () => {
    const project = addKeyframe(withText(), textTarget, 1_500_000)

    expect(text(project).keyframes).toEqual([
      { offsetUs: 500_000, x: 0.5, y: 0.5, size: 0.06, easing: 'linear' },
    ])
  })
})

describe('removeKeyframe', () => {
  test('removes the keyframe under the time', () => {
    const project = removeKeyframe(animated(), overlayTarget, 1_020_000)

    expect(overlay(project).keyframes.map((key) => key.offsetUs)).toEqual([
      2_000_000,
    ])
  })

  test('removing the last keyframe keeps its transform as the static one', () => {
    const once = removeKeyframe(animated(), overlayTarget, 1_000_000)
    const project = removeKeyframe(once, overlayTarget, 3_000_000)

    expect(overlay(project).keyframes).toEqual([])
    expect(overlay(project).transform).toEqual({
      ...DEFAULT_TRANSFORM,
      x: 0.9,
      scale: 1,
    })
  })

  test('removing the last text keyframe keeps its placement', () => {
    const keyed = setTextPlacementAt(
      addKeyframe(withText(), textTarget, 2_000_000),
      't1',
      2_000_000,
      { y: 0.2 }
    )

    const project = removeKeyframe(keyed, textTarget, 2_000_000)

    expect(text(project).keyframes).toEqual([])
    expect(text(project).y).toBe(0.2)
  })

  test('returns the same project when no keyframe is under the time', () => {
    const project = animated()

    const plain = withText()

    expect(removeKeyframe(project, overlayTarget, 2_000_000)).toBe(project)
    expect(removeKeyframe(plain, textTarget, 2_000_000)).toBe(plain)
  })
})

describe('setTransformAt', () => {
  test('without keyframes it patches the static transform', () => {
    const project = setTransformAt(withPhoto(), 'o1', 2_000_000, { x: 0.2 })

    expect(overlay(project).keyframes).toEqual([])
    expect(overlay(project).transform.x).toBe(0.2)
  })

  test('updates the keyframe under the playhead', () => {
    const project = setTransformAt(animated(), 'o1', 3_030_000, { y: 0.1 })

    expect(overlay(project).keyframes.map((key) => key.offsetUs)).toEqual([
      0, 2_000_000,
    ])
    expect(overlay(project).keyframes.at(1)?.transform).toEqual({
      ...DEFAULT_TRANSFORM,
      x: 0.9,
      y: 0.1,
      scale: 1,
    })
  })

  test('adds a keyframe from the interpolated transform elsewhere', () => {
    const project = setTransformAt(animated(), 'o1', 2_000_000, {
      rotation: 30,
    })

    const added = overlay(project).keyframes.at(1)
    expect(added?.offsetUs).toBe(1_000_000)
    expect(added?.transform.rotation).toBe(30)
    expect(added?.transform.x).toBeCloseTo(0.7, 9)
  })

  test('clamps the time into the item and normalizes the values', () => {
    const project = setTransformAt(animated(), 'o1', 9_000_000, {
      rotation: 270,
      opacity: 3,
    })

    expect(overlay(project).keyframes.at(-1)?.offsetUs).toBe(3_000_000)
    expect(overlay(project).keyframes.at(-1)?.transform.rotation).toBe(-90)
    expect(overlay(project).keyframes.at(-1)?.transform.opacity).toBe(1)
  })

  test('a whole placement on a keyframed overlay is one undo step', () => {
    const before = animated()
    const history = commit(
      createHistory(before),
      setTransformAt(before, 'o1', 2_000_000, {
        x: 0.1,
        y: 0.8,
        scale: 4,
        rotation: 120,
      })
    )

    expect(history.past).toEqual([before])
    expect(undo(history).present).toBe(before)
  })

  test('returns the same project when nothing changes', () => {
    const project = animated()

    expect(setTransformAt(project, 'o1', 3_000_000, { x: 0.9 })).toBe(project)
    expect(setTransformAt(project, 'o1', 2_000_000, {})).toBe(project)
  })
})

describe('setTextPlacementAt', () => {
  test('without keyframes it moves and resizes the text, clamped', () => {
    const project = setTextPlacementAt(withText(), 't1', 0, {
      x: 2,
      size: 1,
    })

    expect(text(project)).toMatchObject({ x: 1, size: 0.2, keyframes: [] })
  })

  test('with keyframes it upserts the keyframe at the time', () => {
    const keyed = addKeyframe(withText(), textTarget, 1_000_000)

    const project = setTextPlacementAt(keyed, 't1', 2_000_000, { x: 0.1 })

    expect(text(project).x).toBe(0.5)
    expect(text(project).keyframes).toEqual([
      { offsetUs: 0, x: 0.5, y: 0.5, size: 0.06, easing: 'linear' },
      { offsetUs: 1_000_000, x: 0.1, y: 0.5, size: 0.06, easing: 'linear' },
    ])
    expect(setTextPlacementAt(project, 't1', 2_000_000, { x: 0.1 })).toBe(
      project
    )
  })
})

describe('easeProgress', () => {
  test('every curve starts at 0 and ends at 1, except hold', () => {
    expect(EASINGS.map((easing) => easeProgress(easing, 0))).toEqual([
      0, 0, 0, 0, 0,
    ])
    expect(EASINGS.map((easing) => easeProgress(easing, 1))).toEqual([
      0, 1, 1, 1, 1,
    ])
  })

  test('each curve shapes the middle of the segment', () => {
    expect(easeProgress('hold', 0.5)).toBe(0)
    expect(easeProgress('linear', 0.25)).toBe(0.25)
    expect(easeProgress('easeIn', 0.5)).toBe(0.125)
    expect(easeProgress('easeOut', 0.5)).toBe(0.875)
    expect(easeProgress('easeInOut', 0.25)).toBe(0.15625)
  })
})

describe('setKeyframeEasing', () => {
  test('sets every curve on a text keyframe', () => {
    const keyed = addKeyframe(withText(), textTarget, 1_000_000)
    EASINGS.forEach((easing) => {
      const project = setKeyframeEasing(keyed, textTarget, 1_000_000, easing)
      expect(text(project).keyframes.at(0)?.easing).toBe(easing)
    })
  })

  test('does nothing away from a keyframe', () => {
    const keyed = addKeyframe(withText(), textTarget, 1_000_000)
    expect(setKeyframeEasing(keyed, textTarget, 2_000_000, 'hold')).toBe(keyed)
  })

  test('changes the easing of the keyframe under the time', () => {
    const project = setKeyframeEasing(
      animated(),
      overlayTarget,
      1_000_000,
      'easeInOut'
    )

    expect(overlay(project).keyframes.map((key) => key.easing)).toEqual([
      'easeInOut',
      'linear',
    ])
    expect(
      setKeyframeEasing(project, overlayTarget, 1_000_000, 'easeInOut')
    ).toBe(project)
    expect(setKeyframeEasing(project, overlayTarget, 2_000_000, 'linear')).toBe(
      project
    )
  })
})

describe('keyframes follow the item in time', () => {
  test('moving keeps the offsets, so the animation moves with the item', () => {
    const keyed = animated()
    const project = moveOverlay(keyed, 'o1', 5_000_000)

    expect(overlay(project).keyframes).toBe(overlay(keyed).keyframes)
    expect(evaluateTransform(overlay(project), 7_000_000).x).toBe(0.9)
  })

  test('trimming the start keeps every keyframe at its timeline position', () => {
    const before = overlay(animated())

    const project = trimOverlay(animated(), 'o1', 'start', 1_500_000)

    expect(overlay(project).keyframes.map((key) => key.offsetUs)).toEqual([
      -1_500_000, 500_000,
    ])
    expect(evaluateTransform(overlay(project), 2_000_000)).toEqual(
      evaluateTransform(before, 2_000_000)
    )
  })

  test('trimming the end keeps the offsets', () => {
    const keyed = animated()
    const project = trimOverlay(keyed, 'o1', 'end', -1_000_000)

    expect(overlay(project).keyframes).toBe(overlay(keyed).keyframes)
  })

  test('texts keep their keyframes in place when the start is trimmed', () => {
    const keyed = addKeyframe(withText(), textTarget, 3_000_000)

    const trimmed = trimText(keyed, 't1', 'start', 1_000_000)
    const moved = moveText(keyed, 't1', 0)

    expect(text(trimmed).keyframes.at(0)?.offsetUs).toBe(1_000_000)
    expect(text(moved).keyframes.at(0)?.offsetUs).toBe(2_000_000)
  })

  test('static edits keep the keyframes', () => {
    const keyed = animated()
    const project = setOverlayTransform(keyed, 'o1', { opacity: 0.5 })

    expect(overlay(project).keyframes).toBe(overlay(keyed).keyframes)
  })
})
