import { gifCentiseconds } from '@trimo/core'
import { lzwEncode } from './lzw.ts'
import {
  buildPalette,
  histogramOf,
  paletteLookup,
  quantizeFrame,
} from './quantize.ts'

const TRANSPARENT = 255
const PALETTE_COLORS = 255
const MIN_CODE_SIZE = 8

export type GifEncoder = ReturnType<typeof createGifEncoder>

export function createGifEncoder(width: number, height: number, fps: number) {
  const histogram = histogramOf()
  const frames: Uint16Array[] = []
  return {
    get frameCount() {
      return frames.length
    },
    addFrame(rgba: Uint8Array | Uint8ClampedArray) {
      if (rgba.length !== width * height * 4)
        throw new RangeError('GIF frame does not match the picture size')
      frames.push(quantizeFrame(rgba, histogram))
    },
    finish(write: (chunk: Uint8Array) => void) {
      if (frames.length === 0) throw new RangeError('A GIF needs a frame')
      const palette = buildPalette(histogram, PALETTE_COLORS)
      const lookup = paletteLookup(histogram, palette)
      write(header(width, height, palette))
      let previous: Uint8Array | undefined
      frames.forEach((packed, index) => {
        const indices = new Uint8Array(packed.length)
        for (let i = 0; i < packed.length; i++) indices[i] = lookup[packed[i]!]!
        write(frameBlock(indices, previous, width, height, index, fps))
        previous = indices
      })
      write(Uint8Array.of(0x3b))
    },
  }
}

const u16 = (value: number) => [value & 255, value >> 8]

const header = (
  width: number,
  height: number,
  palette: readonly (readonly [number, number, number])[]
) => {
  const table = new Uint8Array(256 * 3)
  palette.forEach((color, index) => table.set(color, index * 3))
  return Uint8Array.from([
    ...Array.from('GIF89a', (char) => char.charCodeAt(0)),
    ...u16(width),
    ...u16(height),
    0xf7,
    0,
    0,
    ...table,
    0x21,
    0xff,
    11,
    ...Array.from('NETSCAPE2.0', (char) => char.charCodeAt(0)),
    3,
    1,
    0,
    0,
    0,
  ])
}

const frameBlock = (
  indices: Uint8Array,
  previous: Uint8Array | undefined,
  width: number,
  height: number,
  index: number,
  fps: number
) => {
  const box = previous
    ? changedBox(indices, previous, width, height)
    : { left: 0, top: 0, width, height }
  const pixels = cropped(indices, previous, width, box)
  const data = lzwEncode(pixels, MIN_CODE_SIZE)
  const head = [
    0x21,
    0xf9,
    4,
    (1 << 2) | (previous ? 1 : 0),
    ...u16(gifCentiseconds(index, fps)),
    TRANSPARENT,
    0,
    0x2c,
    ...u16(box.left),
    ...u16(box.top),
    ...u16(box.width),
    ...u16(box.height),
    0,
    MIN_CODE_SIZE,
  ]
  const out = new Uint8Array(
    head.length + data.length + Math.ceil(data.length / 255) + 1
  )
  out.set(head)
  let to = head.length
  for (let at = 0; at < data.length; at += 255) {
    const chunk = data.subarray(at, at + 255)
    out[to] = chunk.length
    out.set(chunk, to + 1)
    to += chunk.length + 1
  }
  return out
}

const changedBox = (
  indices: Uint8Array,
  previous: Uint8Array,
  width: number,
  height: number
) => {
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (indices[y * width + x] === previous[y * width + x]) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      bottom = y
    }
  }
  if (right < 0) return { left: 0, top: 0, width: 1, height: 1 }
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const cropped = (
  indices: Uint8Array,
  previous: Uint8Array | undefined,
  width: number,
  box: { left: number; top: number; width: number; height: number }
) => {
  const out = new Uint8Array(box.width * box.height)
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const at = (box.top + y) * width + box.left + x
      out[y * box.width + x] =
        previous && indices[at] === previous[at] ? TRANSPARENT : indices[at]!
    }
  }
  return out
}
