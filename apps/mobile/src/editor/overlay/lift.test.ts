import { describe, expect, test } from 'bun:test'
import {
  addFilterSegment,
  addKeyframe,
  addOverlay,
  createProject,
  insertClips,
  type Project,
  setOverlayBlend,
  setMask,
  toEngineTimeline,
} from '@trimo/core'
import { mirrorsExactly, overlaySourceUs, withoutOverlay } from './lift'

const project = addKeyframe(
  addOverlay(
    insertClips(
      createProject({ id: 'p1', name: 'Test', now: 0 }),
      [
        {
          clipId: 'clip-1',
          asset: {
            id: 'a1',
            uri: 'file:///media/a1.mp4',
            kind: 'video',
            durationUs: 10_000_000,
            width: 1920,
            height: 1080,
          },
        },
      ],
      0
    ),
    {
      id: 'a2',
      uri: 'file:///media/a2.mp4',
      kind: 'video',
      durationUs: 4_000_000,
      width: 1080,
      height: 1080,
    },
    'overlay-1',
    1_000_000
  ),
  { kind: 'overlay', id: 'overlay-1' },
  2_000_000
)

const overlayOf = (current: Project) => {
  const first = current.overlays.at(0)
  if (!first) throw new Error('The project has no overlay')
  return first
}

const overlay = overlayOf(project)

describe('withoutOverlay', () => {
  test('keeps the overlay in the engine timeline, fully transparent', () => {
    const hidden = toEngineTimeline(withoutOverlay(project, 'overlay-1'), {})
    expect(hidden.overlays.map((item) => item.id)).toEqual(['overlay-1'])
    expect(hidden.overlays[0]?.transform.opacity).toBe(0)
    expect(
      hidden.overlays[0]?.keyframes.map((key) => key.transform.opacity)
    ).toEqual([0])
  })

  test('returns the same project when nothing is lifted', () => {
    expect(withoutOverlay(project, null)).toBe(project)
  })
})

describe('mirrorsExactly', () => {
  test('a plain overlay is mirrored exactly', () => {
    expect(mirrorsExactly(project, overlay)).toBe(true)
  })

  test('a mask or a blend mode cannot be mirrored', () => {
    const masked = setMask(
      project,
      { kind: 'overlay', id: 'overlay-1' },
      {
        shape: 'circle',
        feather: 0,
        invert: false,
      }
    )
    const blended = setOverlayBlend(project, 'overlay-1', 'screen')
    expect(mirrorsExactly(masked, overlayOf(masked))).toBe(false)
    expect(mirrorsExactly(blended, overlayOf(blended))).toBe(false)
  })

  test('a filter over the overlay cannot be mirrored', () => {
    const filtered = addFilterSegment(project, 'filter-1', 0, 'warm')
    expect(mirrorsExactly(filtered, overlay)).toBe(false)
  })
})

describe('overlaySourceUs', () => {
  test('maps the playhead to the overlay media time', () => {
    expect(overlaySourceUs(overlay, 1_500_000)).toBe(500_000)
  })

  test('is null outside the overlay', () => {
    expect(overlaySourceUs(overlay, 999_999)).toBeNull()
    expect(overlaySourceUs(overlay, 5_000_000)).toBeNull()
  })
})
