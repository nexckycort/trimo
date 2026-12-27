import { describe, expect, test } from 'bun:test'
import { createGifEncoder } from './encoder.ts'
import { decodeGif, lzwDecode } from './gif.test-support.ts'
import { lzwEncode } from './lzw.ts'

const encode = (
  width: number,
  height: number,
  fps: number,
  frames: Uint8ClampedArray[]
) => {
  const encoder = createGifEncoder(width, height, fps)
  frames.forEach((frame) => encoder.addFrame(frame))
  const chunks: Uint8Array[] = []
  encoder.finish((chunk) => chunks.push(chunk))
  return Uint8Array.from(chunks.flatMap((chunk) => [...chunk]))
}

const solid = (width: number, height: number, [r, g, b]: number[]) => {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) rgba.set([r!, g!, b!, 255], i * 4)
  return rgba
}

const block = (
  base: Uint8ClampedArray,
  width: number,
  box: { x: number; y: number; w: number; h: number },
  color: number[]
) => {
  const frame = base.slice()
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++)
      frame.set([color[0]!, color[1]!, color[2]!, 255], (y * width + x) * 4)
  return frame
}

describe('lzw', () => {
  test('round-trips runs, noise and streams longer than the code table', () => {
    const noise = Uint8Array.from(
      { length: 20_000 },
      (_, i) => (i * 2654435761) >>> 24
    )
    const runs = Uint8Array.from({ length: 9000 }, (_, i) => (i >> 6) & 255)
    for (const data of [Uint8Array.of(7), new Uint8Array(5000), runs, noise]) {
      const encoded = lzwEncode(data, 8)
      expect([...lzwDecode(encoded, 8, data.length)]).toEqual([...data])
    }
  })

  test('works with small alphabets', () => {
    const data = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7) % 4)
    expect([...lzwDecode(lzwEncode(data, 2), 2, data.length)]).toEqual([
      ...data,
    ])
  })
})

describe('GIF encoder', () => {
  const width = 16
  const height = 12
  const red = [255, 0, 0]
  const blue = [0, 0, 255]
  const white = [255, 255, 255]
  const background = solid(width, height, white)
  const moving = (x: number) =>
    block(background, width, { x, y: 3, w: 4, h: 4 }, red)

  test('decodes back to the frames that went in, looping forever', () => {
    const frames = [
      moving(0),
      moving(4),
      moving(8),
      block(background, width, { x: 0, y: 0, w: 16, h: 12 }, blue),
    ]
    const gif = decodeGif(encode(width, height, 10, frames))
    expect(gif.width).toBe(width)
    expect(gif.height).toBe(height)
    expect(gif.loops).toBe(0)
    expect(gif.frames).toHaveLength(4)
    gif.frames.forEach((frame, index) => {
      expect([...frame.rgba]).toEqual([...frames[index]!])
    })
  })

  test('frame delays follow the frame rate and add up exactly', () => {
    const frames = Array.from({ length: 15 }, (_, i) => moving(i % 12))
    const gif = decodeGif(encode(width, height, 15, frames))
    expect(gif.frames.map((frame) => frame.delayCs).slice(0, 3)).toEqual([
      7, 6, 7,
    ])
    expect(gif.frames.reduce((sum, frame) => sum + frame.delayCs, 0)).toBe(100)
  })

  test('stores only the changed rectangle of each later frame', () => {
    const still = Array.from({ length: 6 }, () => background)
    const full = encode(width, height, 10, still)
    const single = encode(width, height, 10, [background])
    expect(full.length - single.length).toBeLessThan(6 * 24)
    const gif = decodeGif(full)
    expect(gif.frames).toHaveLength(6)
    gif.frames
      .slice(1)
      .forEach((frame) => expect(frame.rect).toEqual([0, 0, 1, 1]))
    gif.frames.forEach((frame) =>
      expect([...frame.rgba]).toEqual([...background])
    )
  })

  test('rejects a truncated sub-block or a missing terminator', () => {
    const single = encode(width, height, 10, [background])
    for (const tail of [2, 3])
      expect(() => decodeGif(single.slice(0, -tail))).toThrow('Truncated')
  })

  test('maps more than 255 colours onto a close palette', () => {
    const gradient = new Uint8ClampedArray(64 * 64 * 4)
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++)
        gradient.set([x * 4, y * 4, (x + y) * 2, 255], (y * 64 + x) * 4)
    const gif = decodeGif(encode(64, 64, 10, [gradient]))
    let error = 0
    for (let i = 0; i < gradient.length; i += 4)
      for (let c = 0; c < 3; c++)
        error += Math.abs(gif.frames[0]!.rgba[i + c]! - gradient[i + c]!)
    expect(error / (64 * 64 * 3)).toBeLessThan(6)
  })

  test('rejects a frame of the wrong size and an empty animation', () => {
    const encoder = createGifEncoder(4, 4, 10)
    expect(() => encoder.addFrame(new Uint8ClampedArray(12))).toThrow(
      RangeError
    )
    expect(() => encoder.finish(() => undefined)).toThrow(RangeError)
  })
})
