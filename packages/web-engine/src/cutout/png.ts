const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value
  for (let bit = 0; bit < 8; bit++)
    crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  return crc
})

export async function grayscalePng(
  image: Pick<ImageData, 'width' | 'height' | 'data'>
) {
  const stride = image.width + 1
  const luma = new Uint8Array(stride * image.height)
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++)
      luma[y * stride + x + 1] = image.data[(y * image.width + x) * 4]!
  }
  const compressed = new Uint8Array(
    await new Response(
      new Blob([luma]).stream().pipeThrough(new CompressionStream('deflate'))
    ).arrayBuffer()
  )
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, image.width)
  view.setUint32(4, image.height)
  header[8] = 8
  return new Blob(
    [
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
      chunk('IHDR', header),
      chunk('IDAT', compressed),
      chunk('IEND', new Uint8Array()),
    ],
    { type: 'image/png' }
  )
}

const chunk = (type: string, data: Uint8Array) => {
  const result = new Uint8Array(data.length + 12)
  const view = new DataView(result.buffer)
  view.setUint32(0, data.length)
  result.set(new TextEncoder().encode(type), 4)
  result.set(data, 8)
  let crc = 0xffffffff
  for (let index = 4; index < data.length + 8; index++)
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ result[index]!) & 0xff]!
  view.setUint32(data.length + 8, crc ^ 0xffffffff)
  return result
}
