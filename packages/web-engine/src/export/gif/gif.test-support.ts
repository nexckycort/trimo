export type DecodedGif = {
  width: number
  height: number
  loops: number | null
  frames: { rgba: Uint8ClampedArray; delayCs: number; rect: number[] }[]
}

export function lzwDecode(
  data: Uint8Array,
  minCodeSize: number,
  pixels: number
) {
  const clear = 1 << minCodeSize
  const end = clear + 1
  const out = new Uint8Array(pixels)
  let written = 0
  let table: number[][] = []
  const reset = () => {
    table = Array.from({ length: clear }, (_, i) => [i])
    table.push([], [])
  }
  reset()
  let codeSize = minCodeSize + 1
  let buffer = 0
  let bits = 0
  let position = 0
  let previous: number[] | null = null
  while (written < pixels) {
    while (bits < codeSize) {
      if (position >= data.length) return out
      buffer |= data[position++]! << bits
      bits += 8
    }
    const code = buffer & ((1 << codeSize) - 1)
    buffer >>>= codeSize
    bits -= codeSize
    if (code === clear) {
      reset()
      codeSize = minCodeSize + 1
      previous = null
      continue
    }
    if (code === end) break
    let entry: number[]
    if (code < table.length) entry = table[code]!
    else if (previous) entry = [...previous, previous[0]!]
    else throw new Error('Corrupt LZW stream')
    for (const value of entry) if (written < pixels) out[written++] = value
    if (previous && table.length < 4096) table.push([...previous, entry[0]!])
    previous = entry
    if (table.length === 1 << codeSize && codeSize < 12) codeSize++
  }
  return out
}

export function decodeGif(bytes: Uint8Array): DecodedGif {
  const text = (at: number, length: number) =>
    String.fromCharCode(...bytes.subarray(at, at + length))
  if (text(0, 6) !== 'GIF89a') throw new Error('Not a GIF89a file')
  const u16 = (at: number) => bytes[at]! | (bytes[at + 1]! << 8)
  const width = u16(6)
  const height = u16(8)
  const packed = bytes[10]!
  let position = 13
  let table: Uint8Array = new Uint8Array(0)
  if (packed & 0x80) {
    const size = 3 * (1 << ((packed & 7) + 1))
    table = bytes.subarray(position, position + size)
    position += size
  }
  const canvas = new Uint8ClampedArray(width * height * 4)
  const frames: DecodedGif['frames'] = []
  let loops: number | null = null
  let control = { delayCs: 0, transparent: -1, disposal: 0 }
  const subBlocks = () => {
    const parts: number[] = []
    while (bytes[position] !== 0) {
      const length = bytes[position++]
      if (length === undefined || position + length > bytes.length)
        throw new Error('Truncated GIF sub-block')
      parts.push(...bytes.subarray(position, position + length))
      position += length
    }
    position++
    return Uint8Array.from(parts)
  }
  while (position < bytes.length) {
    const marker = bytes[position++]!
    if (marker === 0x3b) break
    if (marker === 0x21) {
      const label = bytes[position++]!
      if (label === 0xf9) {
        position++
        const flags = bytes[position]!
        control = {
          disposal: (flags >> 2) & 7,
          delayCs: u16(position + 1),
          transparent: flags & 1 ? bytes[position + 3]! : -1,
        }
        position += 5
        continue
      }
      if (label === 0xff) {
        const length = bytes[position++]!
        const name = text(position, length)
        position += length
        const data = subBlocks()
        if (name === 'NETSCAPE2.0') loops = data[1]! | (data[2]! << 8)
        continue
      }
      subBlocks()
      continue
    }
    if (marker !== 0x2c) throw new Error(`Unexpected block ${marker}`)
    const left = u16(position)
    const top = u16(position + 2)
    const frameWidth = u16(position + 4)
    const frameHeight = u16(position + 6)
    const flags = bytes[position + 8]!
    position += 9
    let colors: Uint8Array = table
    if (flags & 0x80) {
      const size = 3 * (1 << ((flags & 7) + 1))
      colors = bytes.subarray(position, position + size)
      position += size
    }
    const minCodeSize = bytes[position++]!
    const indices = lzwDecode(
      subBlocks(),
      minCodeSize,
      frameWidth * frameHeight
    )
    for (let y = 0; y < frameHeight; y++) {
      for (let x = 0; x < frameWidth; x++) {
        const index = indices[y * frameWidth + x]!
        if (index === control.transparent) continue
        const at = ((top + y) * width + left + x) * 4
        canvas[at] = colors[index * 3]!
        canvas[at + 1] = colors[index * 3 + 1]!
        canvas[at + 2] = colors[index * 3 + 2]!
        canvas[at + 3] = 255
      }
    }
    frames.push({
      rgba: canvas.slice(),
      delayCs: control.delayCs,
      rect: [left, top, frameWidth, frameHeight],
    })
    control = { delayCs: 0, transparent: -1, disposal: 0 }
  }
  return { width, height, loops, frames }
}
