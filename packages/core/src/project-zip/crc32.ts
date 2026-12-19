const SLICES = 16

const TABLE = new Int32Array(256 * SLICES)
for (let index = 0; index < 256; index++) {
  let value = index
  for (let bit = 0; bit < 8; bit++)
    value = value & 1 ? 0xed_b8_83_20 ^ (value >>> 1) : value >>> 1
  TABLE[index] = value
}
for (let at = 256; at < TABLE.length; at++) {
  const previous = TABLE[at - 256]!
  TABLE[at] = TABLE[previous & 0xff]! ^ (previous >>> 8)
}

export const crc32 = (bytes: Uint8Array, previous = 0) => {
  let crc = ~previous
  let at = 0
  for (const end = bytes.length - 15; at < end; at += SLICES) {
    crc =
      TABLE[3840 + (bytes[at]! ^ (crc & 0xff))]! ^
      TABLE[3584 + (bytes[at + 1]! ^ ((crc >>> 8) & 0xff))]! ^
      TABLE[3328 + (bytes[at + 2]! ^ ((crc >>> 16) & 0xff))]! ^
      TABLE[3072 + (bytes[at + 3]! ^ (crc >>> 24))]! ^
      TABLE[2816 + bytes[at + 4]!]! ^
      TABLE[2560 + bytes[at + 5]!]! ^
      TABLE[2304 + bytes[at + 6]!]! ^
      TABLE[2048 + bytes[at + 7]!]! ^
      TABLE[1792 + bytes[at + 8]!]! ^
      TABLE[1536 + bytes[at + 9]!]! ^
      TABLE[1280 + bytes[at + 10]!]! ^
      TABLE[1024 + bytes[at + 11]!]! ^
      TABLE[768 + bytes[at + 12]!]! ^
      TABLE[512 + bytes[at + 13]!]! ^
      TABLE[256 + bytes[at + 14]!]! ^
      TABLE[bytes[at + 15]!]!
  }
  for (; at < bytes.length; at++)
    crc = TABLE[(crc ^ bytes[at]!) & 0xff]! ^ (crc >>> 8)
  return ~crc >>> 0
}
