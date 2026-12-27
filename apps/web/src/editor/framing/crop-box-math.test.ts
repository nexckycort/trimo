import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_MASK,
  setClipCrop,
  setClipTransformAt,
  setMask,
  showUncropped,
} from '@trimo/core'
import { threeClips } from '../timeline/fixtures.test-support'
import { cropWindow, uncroppedRect } from './crop-box-math'

describe('crop box', () => {
  test('the uncropped source is centered in the preview frame', () => {
    expect(
      uncroppedRect(
        { x: 10, y: 0, width: 160, height: 160 },
        { width: 1920, height: 1080 }
      )
    ).toEqual({ x: 10, y: 35, width: 160, height: 90 })
  })

  test('the window follows the crop fractions', () => {
    expect(
      cropWindow(
        { x: 10, y: 35, width: 160, height: 90 },
        { left: 0.25, top: 0.5, right: 0.25, bottom: 0.25 }
      )
    ).toEqual({ x: 50, y: 80, width: 80, height: 22.5 })
  })

  test('the clip being cropped shows its whole source, the others keep theirs', () => {
    const crop = { left: 0.1, top: 0, right: 0, bottom: 0 }
    const project = setMask(
      setClipCrop(
        setClipCrop(
          setClipTransformAt(threeClips(), 'a', 0, { scale: 2 }),
          'a',
          crop
        ),
        'b',
        crop
      ),
      { kind: 'clip', id: 'a' },
      DEFAULT_MASK
    )
    const shown = showUncropped(project, 'a')
    expect(shown.clips[0]?.crop.left).toBe(0)
    expect(shown.clips[0]?.transform.scale).toBe(1)
    expect(shown.clips[0]?.mask).toBeUndefined()
    expect(shown.clips[1]?.crop).toBe(project.clips[1]?.crop)
    expect(showUncropped(project, null)).toBe(project)
  })
})
