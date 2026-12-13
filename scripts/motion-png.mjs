import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'

export const decodePng = (png) => {
  const bytes = Buffer.from(png)
  assert.equal(bytes.subarray(0, 8).toString('latin1'), '\x89PNG\r\n\x1a\n')
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  assert.equal(bytes[25], 6)
  const idat = []
  for (let offset = 8; offset < bytes.length; ) {
    const length = bytes.readUInt32BE(offset)
    if (bytes.toString('latin1', offset + 4, offset + 8) === 'IDAT')
      idat.push(bytes.subarray(offset + 8, offset + 8 + length))
    offset += length + 12
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * 4
  const rgba = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++)
    raw.copy(rgba, y * stride, y * (stride + 1) + 1, (y + 1) * (stride + 1))
  return { width, height, rgba }
}

export const assertTransparentWithForeground = (png) => {
  const { rgba } = decodePng(png)
  assert.equal(rgba[3], 0)
  assert.ok(rgba.some((value, index) => index % 4 === 3 && value === 255))
}
