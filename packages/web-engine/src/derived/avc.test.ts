import { expect, test } from 'bun:test'
import { avcCodec, fitMedia } from './avc.ts'

test('derived video keeps its aspect within the long side and even dimensions', () => {
  expect(fitMedia(3840, 2160, 1920)).toEqual({ width: 1920, height: 1080 })
  expect(fitMedia(1080, 1920, 360)).toEqual({ width: 202, height: 360 })
  expect(fitMedia(480, 320, 1920)).toEqual({ width: 480, height: 320 })
  expect(fitMedia(5472, 3648, 720, 1)).toEqual({ width: 720, height: 480 })
})

test('the AVC level grows with the frame so 3:2 and square full-size frames stay valid at 60 fps', () => {
  expect(avcCodec({ width: 1920, height: 1080 })).toBe('avc1.42e02a')
  expect(avcCodec({ width: 1080, height: 1920 })).toBe('avc1.42e02a')
  expect(avcCodec({ width: 1920, height: 1280 })).toBe('avc1.42e033')
  expect(avcCodec({ width: 1920, height: 1920 })).toBe('avc1.42e033')
  expect(avcCodec({ width: 360, height: 202 })).toBe('avc1.42e02a')
})
