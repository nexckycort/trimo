import { expect, test } from 'bun:test'
import { inflateSync } from 'node:zlib'
import {
  buildMotionScene,
  buildVectorScene,
  GRAPHIC_SIZE,
  VECTOR_SHAPES,
  type GraphicShape,
} from '@trimo/core'
import { encodeShapes, rasterizeShapes } from './rasterize.js'

const decodePng = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  expect(Buffer.from(png.subarray(0, 8)).toString('latin1')).toBe(
    '\x89PNG\r\n\x1a\n'
  )
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  expect([png[24], png[25]]).toEqual([8, 6])
  const idat: Buffer[] = []
  for (let offset = 8; offset < png.length;) {
    const length = view.getUint32(offset)
    const name = Buffer.from(png.subarray(offset + 4, offset + 8)).toString()
    if (name === 'IDAT')
      idat.push(Buffer.from(png.subarray(offset + 8, offset + 8 + length)))
    offset += length + 12
  }
  const raw = inflateSync(Buffer.concat(idat))
  const rgba = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++)
    raw.copy(
      rgba,
      y * width * 4,
      y * (width * 4 + 1) + 1,
      (y + 1) * (width * 4 + 1)
    )
  return {
    width,
    height,
    pixel: (x: number, y: number) =>
      Array.from(rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)),
  }
}

const at = <T>(items: readonly T[], index: number) => {
  const item = items[index]
  if (item === undefined) throw new Error(`Missing item ${index}`)
  return item
}

const timing = { startUs: 0, durationUs: 3_000_000 }

test('encodes every shape kind into the flat wire format', () => {
  const shapes: GraphicShape[] = [
    {
      kind: 'rect',
      color: '#010203',
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      radius: 5,
    },
    { kind: 'ellipse', color: '#ff0000', cx: 1, cy: 2, rx: 3, ry: 4 },
    { kind: 'ring', color: '#00ff00', cx: 1, cy: 2, rx: 3, ry: 4, width: 5 },
    {
      kind: 'polygon',
      color: '#0000ff',
      points: [
        { x: 0, y: 1 },
        { x: 2, y: 3 },
        { x: 4, y: 5 },
      ],
    },
    { kind: 'polyline', color: '#ffffff', width: 6, points: [{ x: 7, y: 8 }] },
  ]
  expect(encodeShapes(shapes)).toEqual([
    1, 1, 2, 3, 1, 2, 3, 4, 5, 2, 255, 0, 0, 1, 2, 3, 4, 3, 0, 255, 0, 1, 2, 3,
    4, 5, 4, 0, 0, 255, 3, 0, 1, 2, 3, 4, 5, 5, 255, 255, 255, 6, 1, 7, 8,
  ])
})

test('the route graphic rasterizes to a transparent PNG with an opaque, colored line', async () => {
  const route = buildMotionScene({
    ...timing,
    preset: 'route',
    title: 'Ride',
    aspect: 16 / 9,
    points: [
      { x: 0, y: 0.5 },
      { x: 1, y: 0.5 },
    ],
  })
  const image = decodePng(await rasterizeShapes(at(route.graphics, 0).shapes))
  expect([image.width, image.height]).toEqual([GRAPHIC_SIZE, GRAPHIC_SIZE])
  expect(image.pixel(0, 0)).toEqual([0, 0, 0, 0])
  expect(image.pixel(256, 256)).toEqual([0xff, 0xb4, 0x54, 255])
  expect(image.pixel(256, 256 - 7)).toEqual([0x20, 0x25, 0x2d, 255])
  expect(image.pixel(256, 256 - 40)).toEqual([0, 0, 0, 0])
  const marker = decodePng(await rasterizeShapes(at(route.graphics, 1).shapes))
  expect(marker.pixel(256, 256)).toEqual([0xff, 0xb4, 0x54, 255])
  expect(marker.pixel(256, 256 - 180)).toEqual([255, 255, 255, 255])
  expect(marker.pixel(10, 10)[3]).toBe(0)
})

test('the waveform graphic draws one opaque bar per amplitude', async () => {
  const wave = buildMotionScene({
    ...timing,
    preset: 'waveform',
    title: 'Song',
    samples: [1, 0, 1],
  })
  const image = decodePng(await rasterizeShapes(at(wave.graphics, 0).shapes))
  const bars = at(wave.graphics, 0).shapes.flatMap((shape) =>
    shape.kind === 'rect' ? [shape] : []
  )
  expect(bars).toHaveLength(3)
  const tall = at(bars, 0)
  expect(image.pixel(tall.x + 2, 256)).toEqual([0xff, 0xb4, 0x54, 255])
  expect(image.pixel(tall.x + 2, 256 - 160)[3]).toBe(0)
  expect(image.pixel(at(bars, 1).x + 2, 256 - 20)[3]).toBe(0)
})

test('all five vector primitives are transparent outside and solid inside', async () => {
  const frame = {
    offsetUs: 0,
    x: 0.5,
    y: 0.5,
    scale: 0.5,
    rotation: 0,
    opacity: 1,
  }
  const scene = buildVectorScene({
    ...timing,
    layers: VECTOR_SHAPES.map((shape) => ({
      shape,
      color: '#abcdef',
      frames: [frame],
    })),
  })
  const images = await Promise.all(
    scene.graphics.map(async (graphic) =>
      decodePng(await rasterizeShapes(graphic.shapes))
    )
  )
  for (const image of images) {
    expect(image.pixel(0, 0)).toEqual([0, 0, 0, 0])
    expect(image.pixel(511, 511)).toEqual([0, 0, 0, 0])
  }
  expect(at(images, 0).pixel(256, 256)).toEqual([0xab, 0xcd, 0xef, 255])
  expect(at(images, 1).pixel(256, 256)).toEqual([0xab, 0xcd, 0xef, 255])
  expect(at(images, 2).pixel(256, 400)).toEqual([0xab, 0xcd, 0xef, 255])
  expect(at(images, 3).pixel(256, 256)[3]).toBe(0)
  expect(at(images, 3).pixel(256, 256 - 210)).toEqual([0xab, 0xcd, 0xef, 255])
  expect(at(images, 4).pixel(256, 150)).toEqual([0xab, 0xcd, 0xef, 255])
})

test('rejects shapes the rasterizer cannot draw and keeps working afterwards', async () => {
  const bad: GraphicShape = {
    kind: 'rect',
    color: '#000000',
    x: 0,
    y: 0,
    width: Number.NaN,
    height: 1,
    radius: 0,
  }
  await expect(rasterizeShapes([bad])).rejects.toThrow('could not be rendered')
  const good: GraphicShape = {
    kind: 'ellipse',
    color: '#000000',
    cx: 8,
    cy: 8,
    rx: 4,
    ry: 4,
  }
  expect(decodePng(await rasterizeShapes([good])).pixel(8, 8)[3]).toBe(255)
})
