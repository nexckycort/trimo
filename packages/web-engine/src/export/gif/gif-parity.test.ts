import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { gifCentiseconds } from '@trimo/core'
import { createGifEncoder } from './encoder.ts'

type Frames = (frame: number, x: number, y: number) => readonly number[]

const gradient: Frames = (frame, x, y) => [
  (x * 8 + frame * 20) & 255,
  (y * 10 + frame * 5) & 255,
  ((x ^ y) * 9 + frame * 40) & 255,
]

const randomColors = (width: number, height: number): Frames => {
  const table = new Map<number, number[]>()
  let state = 99
  for (let frame = 0; frame < 2; frame++)
    for (let i = 0; i < width * height; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) | 0
      table.set(frame * width * height + i, [
        (state >>> 24) & 255,
        (state >>> 16) & 255,
        (state >>> 8) & 255,
      ])
    }
  return (frame, x, y) => table.get(frame * width * height + y * width + x)!
}

const CASES = [
  {
    name: 'gradient',
    width: 32,
    height: 24,
    frames: 6,
    fps: 15,
    pixels: gradient,
  },
  {
    name: 'noise',
    width: 96,
    height: 64,
    frames: 2,
    fps: 10,
    pixels: randomColors(96, 64),
  },
]

const encode = (testCase: (typeof CASES)[number]) => {
  const encoder = createGifEncoder(
    testCase.width,
    testCase.height,
    testCase.fps
  )
  for (let frame = 0; frame < testCase.frames; frame++) {
    const rgba = new Uint8ClampedArray(testCase.width * testCase.height * 4)
    for (let y = 0; y < testCase.height; y++)
      for (let x = 0; x < testCase.width; x++)
        rgba.set(
          [...testCase.pixels(frame, x, y), 255],
          (y * testCase.width + x) * 4
        )
    encoder.addFrame(rgba)
  }
  const chunks: Uint8Array[] = []
  encoder.finish((chunk) => chunks.push(chunk))
  return Buffer.concat(chunks)
}

const line = (testCase: (typeof CASES)[number]) => {
  const bytes = encode(testCase)
  const delays = Array.from({ length: testCase.frames }, (_, frame) =>
    gifCentiseconds(frame, testCase.fps)
  )
  return [
    'gif',
    testCase.name,
    testCase.width,
    testCase.height,
    delays.join(','),
    bytes.length,
    createHash('sha256').update(bytes).digest('hex'),
  ].join('|')
}

const fixture = new URL(
  '../../../../../apps/mobile/modules/trimo-engine/fixtures/gif-parity.txt',
  import.meta.url
)

test('the GIF fixture the Android encoder is checked against is current', async () => {
  const expected = `${CASES.map(line).join('\n')}\n`
  if (process.env.UPDATE_FIXTURES) await Bun.write(fixture, expected)
  expect(await Bun.file(fixture).text()).toBe(expected)
})
