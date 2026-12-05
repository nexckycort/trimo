import { describe, expect, test } from 'bun:test'
import { setTransition } from '@trimo/core'
import { sceneOf, threeClips, VIEW } from './fixtures.test-support'
import { hitTest, zoneAt } from './hit-test'
import { RULER_HEIGHT, TRACK_TOP } from './metrics'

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

describe('zoneAt', () => {
  test('a narrow item splits into thirds so it can still be moved', () => {
    expect(zoneAt(101, 100, 112)).toBe('start')
    expect(zoneAt(106, 100, 112)).toBe('body')
    expect(zoneAt(111, 100, 112)).toBe('end')
    expect(zoneAt(99, 100, 112)).toBeNull()
  })
})
