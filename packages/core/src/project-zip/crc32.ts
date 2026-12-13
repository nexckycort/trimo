const TABLE = Uint32Array.from({ length: 256 }, (_, index) =>
  Array.from({ length: 8 }).reduce<number>(
    (value) => (value & 1 ? 0xed_b8_83_20 ^ (value >>> 1) : value >>> 1),
    index
  )
)

export const crc32 = (bytes: Uint8Array, previous = 0) => {
  let crc = ~previous >>> 0
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return ~crc >>> 0
}
