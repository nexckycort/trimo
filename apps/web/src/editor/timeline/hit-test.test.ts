import { describe, expect, test } from 'bun:test'
import { addKeyframe, setTransition } from '@trimo/core'
import { sceneOf, threeClips, VIEW } from './fixtures.test-support'
import { hitTest, keyframeAt, zoneAt } from './hit-test'
import {
  KEYFRAME_INSET,
  RULER_HEIGHT,
  TRACK_HEIGHT,
  TRACK_TOP,
} from './metrics'

const scene = sceneOf()
const trackY = TRACK_TOP + 10

describe('hitTest', () => {
  test('the ruler scrubs', () => {
    expect(hitTest(scene, VIEW, 0, 120, RULER_HEIGHT - 1)).toEqual({
      kind: 'ruler',
    })
  })

  test('a clip body moves the clip, its edges trim it', () => {
    expect(hitTest(scene, VIEW, 0, 400, trackY)).toMatchObject({
      lane: 'clip',
      id: 'b',
      index: 1,
      zone: 'body',
    })
    expect(hitTest(scene, VIEW, 0, 201, trackY)).toMatchObject({
      id: 'b',
      zone: 'start',
    })
    expect(hitTest(scene, VIEW, 0, 596, trackY)).toMatchObject({
      id: 'b',
      zone: 'end',
    })
  })

  test('both edges under a transition can still be trimmed', () => {
    const blended = sceneOf(
      setTransition(threeClips(), 'b', {
        kind: 'dissolve',
        durationUs: 1_000_000,
      })
    )
    expect(hitTest(blended, VIEW, 0, 595, trackY)).toMatchObject({
      id: 'b',
      zone: 'end',
    })
    expect(hitTest(blended, VIEW, 0, 503, trackY)).toMatchObject({
      id: 'c',
      zone: 'start',
    })
    expect(hitTest(blended, VIEW, 0, 550, trackY)).toMatchObject({
      id: 'c',
      zone: 'body',
    })
  })

  test('past the last clip there is nothing', () => {
    expect(hitTest(scene, VIEW, 0, 900, trackY)).toEqual({ kind: 'empty' })
  })

  test('lane items are hit at their own row, also when scrolled down', () => {
    const text = scene.items.find((item) => item.lane === 'text')!
    expect(hitTest(scene, VIEW, 0, 350, text.top + 4)).toMatchObject({
      lane: 'text',
      id: 'title',
      zone: 'body',
    })
    expect(hitTest(scene, VIEW, 40, 350, text.top - 36)).toMatchObject({
      id: 'title',
    })
  })
})

describe('cut buttons', () => {
  const middle = TRACK_TOP + TRACK_HEIGHT / 2

  test('the middle of a cut picks the transition of the outgoing clip', () => {
    expect(hitTest(scene, VIEW, 0, 200, middle)).toEqual({
      kind: 'cut',
      id: 'a',
      index: 0,
    })
    expect(hitTest(scene, VIEW, 0, 612, middle)).toEqual({
      kind: 'cut',
      id: 'b',
      index: 1,
    })
  })

  test.each([trackY, TRACK_TOP + TRACK_HEIGHT - 10])(
    'the edges still trim at y=%i',
    (y) => {
      expect(hitTest(scene, VIEW, 0, 202, y)).toMatchObject({
        id: 'b',
        zone: 'start',
      })
    }
  )

  test('a cut next to the selected clip leaves its handles free', () => {
    expect(hitTest(scene, VIEW, 0, 202, middle, 1)).toMatchObject({
      kind: 'item',
      id: 'b',
      zone: 'start',
    })
  })
})

describe('zoneAt', () => {
  test('a narrow item splits into thirds so it can still be moved', () => {
    expect(zoneAt(101, 100, 112)).toBe('start')
    expect(zoneAt(106, 100, 112)).toBe('body')
    expect(zoneAt(111, 100, 112)).toBe('end')
    expect(zoneAt(99, 100, 112)).toBeNull()
  })
})

describe('keyframeAt', () => {
  const keyed = sceneOf(
    addKeyframe(
      addKeyframe(threeClips(), { kind: 'clip', id: 'b' }, 3_000_000),
      { kind: 'text', id: 'title' },
      3_500_000
    )
  )
  const diamondY = TRACK_TOP + TRACK_HEIGHT - KEYFRAME_INSET
  const text = keyed.items.find((item) => item.id === 'title')
  if (!text) throw new Error('the fixture has a text')

  test('finds the diamond of the selected clip near the pointer', () => {
    const clip = { lane: 'clip' as const, index: 1 }
    expect(keyframeAt(keyed, VIEW, 0, 305, diamondY, clip)).toBe(3_000_000)
    expect(keyframeAt(keyed, VIEW, 0, 320, diamondY, clip)).toBeNull()
    expect(keyframeAt(keyed, VIEW, 0, 300, TRACK_TOP + 10, clip)).toBeNull()
  })

  test('ignores keyframes of items that are not selected', () => {
    expect(
      keyframeAt(keyed, VIEW, 0, 300, diamondY, { lane: 'clip', index: 0 })
    ).toBeNull()
    expect(
      keyframeAt(keyed, VIEW, 0, 300, diamondY, { lane: null, index: -1 })
    ).toBeNull()
  })

  test('finds a selected text keyframe in its lane, following the scroll', () => {
    const selected = { lane: 'text' as const, index: text.index }
    const middle = text.top + text.height / 2
    expect(keyframeAt(keyed, VIEW, 0, 352, middle, selected)).toBe(3_500_000)
    expect(keyframeAt(keyed, VIEW, 20, 352, middle - 20, selected)).toBe(
      3_500_000
    )
    expect(keyframeAt(keyed, VIEW, 0, 352, text.top - 4, selected)).toBeNull()
  })
})
