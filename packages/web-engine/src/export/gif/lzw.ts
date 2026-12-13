const MAX_CODES = 4096
const HASH_SIZE = 9973

export function lzwEncode(indices: Uint8Array, minCodeSize: number) {
  const clear = 1 << minCodeSize
  const end = clear + 1
  const output: number[] = []
  const keys = new Int32Array(HASH_SIZE)
  const codes = new Int32Array(HASH_SIZE)
  let codeSize = minCodeSize + 1
  let next = end + 1
  let buffer = 0
  let bits = 0
  const emit = (code: number) => {
    buffer |= code << bits
    bits += codeSize
    while (bits >= 8) {
      output.push(buffer & 255)
      buffer >>>= 8
      bits -= 8
    }
  }
  const reset = () => {
    keys.fill(-1)
    codeSize = minCodeSize + 1
    next = end + 1
  }
  reset()
  emit(clear)
  let prefix = indices[0]!
  for (let i = 1; i < indices.length; i++) {
    const byte = indices[i]!
    const key = (prefix << 8) | byte
    let slot = (byte << 5) ^ prefix
    slot %= HASH_SIZE
    let found = -1
    while (keys[slot] !== -1) {
      if (keys[slot] === key) {
        found = codes[slot]!
        break
      }
      slot = (slot + 1) % HASH_SIZE
    }
    if (found !== -1) {
      prefix = found
      continue
    }
    emit(prefix)
    if (next < MAX_CODES) {
      keys[slot] = key
      codes[slot] = next
      if (next === 1 << codeSize) codeSize++
      next++
    } else {
      emit(clear)
      reset()
    }
    prefix = byte
  }
  emit(prefix)
  emit(end)
  if (bits > 0) output.push(buffer & 255)
  return Uint8Array.from(output)
}
