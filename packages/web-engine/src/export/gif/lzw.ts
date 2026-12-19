const MAX_CODES = 4096
const TABLE_BITS = 13
const TABLE_SIZE = 1 << TABLE_BITS

export function lzwEncode(indices: Uint8Array, minCodeSize: number) {
  const clear = 1 << minCodeSize
  const end = clear + 1
  const output = new Uint8Array(((indices.length * 3) >> 1) + 16)
  const keys = new Int32Array(TABLE_SIZE).fill(-1)
  const codes = new Uint16Array(TABLE_SIZE)
  let at = 0
  let codeSize = minCodeSize + 1
  let next = end + 1
  let buffer = clear
  let bits = codeSize
  let prefix = indices[0]!
  for (let i = 1; i < indices.length; i++) {
    const byte = indices[i]!
    const key = (prefix << 8) | byte
    let slot = Math.imul(key, 0x9e_37_79_b1) >>> (32 - TABLE_BITS)
    let stored = keys[slot]!
    while (stored !== -1 && stored !== key) {
      slot = (slot + 1) & (TABLE_SIZE - 1)
      stored = keys[slot]!
    }
    if (stored === key) {
      prefix = codes[slot]!
      continue
    }
    buffer |= prefix << bits
    bits += codeSize
    if (next < MAX_CODES) {
      keys[slot] = key
      codes[slot] = next
      if (next === 1 << codeSize) codeSize++
      next++
    } else {
      while (bits >= 8) {
        output[at++] = buffer
        buffer >>>= 8
        bits -= 8
      }
      buffer |= clear << bits
      bits += codeSize
      keys.fill(-1)
      codeSize = minCodeSize + 1
      next = end + 1
    }
    while (bits >= 8) {
      output[at++] = buffer
      buffer >>>= 8
      bits -= 8
    }
    prefix = byte
  }
  for (const code of [prefix, end]) {
    while (bits >= 8) {
      output[at++] = buffer
      buffer >>>= 8
      bits -= 8
    }
    buffer |= code << bits
    bits += codeSize
  }
  while (bits > 0) {
    output[at++] = buffer
    buffer >>>= 8
    bits -= 8
  }
  return output.slice(0, at)
}
