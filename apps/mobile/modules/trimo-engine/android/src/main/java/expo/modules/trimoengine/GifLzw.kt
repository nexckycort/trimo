package expo.modules.trimoengine

object GifLzw {
  private const val MAX_CODES = 4096
  private const val TABLE_BITS = 13
  private const val TABLE_SIZE = 1 shl TABLE_BITS
  private const val HASH = -0x61c8864f

  fun encode(indices: ByteArray, minCodeSize: Int): ByteArray {
    val clear = 1 shl minCodeSize
    val end = clear + 1
    val output = ByteArray(indices.size * 3 / 2 + 16)
    val keys = IntArray(TABLE_SIZE) { -1 }
    val codes = ShortArray(TABLE_SIZE)
    var at = 0
    var codeSize = minCodeSize + 1
    var next = end + 1
    var buffer = clear
    var bits = codeSize
    var prefix = indices[0].toInt() and 255
    for (i in 1 until indices.size) {
      val byte = indices[i].toInt() and 255
      val key = (prefix shl 8) or byte
      var slot = (key * HASH) ushr (32 - TABLE_BITS)
      var stored = keys[slot]
      while (stored != -1 && stored != key) {
        slot = (slot + 1) and (TABLE_SIZE - 1)
        stored = keys[slot]
      }
      if (stored == key) {
        prefix = codes[slot].toInt()
        continue
      }
      buffer = buffer or (prefix shl bits)
      bits += codeSize
      if (next < MAX_CODES) {
        keys[slot] = key
        codes[slot] = next.toShort()
        if (next == 1 shl codeSize) codeSize++
        next++
      } else {
        while (bits >= 8) {
          output[at++] = buffer.toByte()
          buffer = buffer ushr 8
          bits -= 8
        }
        buffer = buffer or (clear shl bits)
        bits += codeSize
        keys.fill(-1)
        codeSize = minCodeSize + 1
        next = end + 1
      }
      while (bits >= 8) {
        output[at++] = buffer.toByte()
        buffer = buffer ushr 8
        bits -= 8
      }
      prefix = byte
    }
    for (code in intArrayOf(prefix, end)) {
      while (bits >= 8) {
        output[at++] = buffer.toByte()
        buffer = buffer ushr 8
        bits -= 8
      }
      buffer = buffer or (code shl bits)
      bits += codeSize
    }
    while (bits > 0) {
      output[at++] = buffer.toByte()
      buffer = buffer ushr 8
      bits -= 8
    }
    return output.copyOf(at)
  }
}
