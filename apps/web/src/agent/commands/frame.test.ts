import { describe, expect, it } from 'bun:test'
import { scaledFrameSize } from './frame-model'

describe('captured frame sizing', () => {
  it('keeps the aspect ratio while limiting the long side', () => {
    expect(scaledFrameSize(3840, 2160, 768)).toEqual({
      width: 768,
      height: 432,
    })
  })

  it('does not enlarge a frame smaller than the requested size', () => {
    expect(scaledFrameSize(640, 360, 768)).toEqual({
      width: 640,
      height: 360,
    })
  })

  it('keeps empty dimensions at one pixel', () => {
    expect(scaledFrameSize(0, 0, 768)).toEqual({ width: 1, height: 1 })
  })
})
