import { expect, test } from 'bun:test'
import { inflateSync } from 'node:zlib'
import { grayscalePng } from './png.ts'

test('a photo matte is an 8-bit grayscale PNG holding the red channel as luma', async () => {
  const image = {
    width: 2,
    height: 2,
    data: Uint8ClampedArray.of(
      0,
      9,
      9,
      255,
      255,
      9,
      9,
      255,
      128,
      9,
      9,
      255,
      64,
      9,
      9,
      255
    ),
  }
  const png = new Uint8Array(await (await grayscalePng(image)).arrayBuffer())
  const view = new DataView(png.buffer)
  const chunks = new Map<string, Uint8Array>()
  for (let offset = 8; offset < png.length;) {
    const length = view.getUint32(offset)
    const type = new TextDecoder().decode(png.subarray(offset + 4, offset + 8))
    const body = png.subarray(offset + 4, offset + 8 + length)
    expect(view.getUint32(offset + 8 + length)).toBe(Bun.hash.crc32(body))
    chunks.set(type, png.subarray(offset + 8, offset + 8 + length))
    offset += length + 12
  }
  expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  expect([...chunks.keys()]).toEqual(['IHDR', 'IDAT', 'IEND'])
  expect([...chunks.get('IHDR')!]).toEqual([
    0, 0, 0, 2, 0, 0, 0, 2, 8, 0, 0, 0, 0,
  ])
  expect([...inflateSync(chunks.get('IDAT')!)]).toEqual([0, 0, 255, 0, 128, 64])
})
