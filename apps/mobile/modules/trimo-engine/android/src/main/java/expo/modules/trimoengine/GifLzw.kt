package expo.modules.trimoengine

import java.io.ByteArrayOutputStream

object GifLzw {
  private const val MAX_CODES = 4096
  private const val HASH_SIZE = 9973

  fun encode(indices: ByteArray, minCodeSize: Int): ByteArray {
    val clear = 1 shl minCodeSize
    val end = clear + 1
    val output = ByteArrayOutputStream()
    val keys = IntArray(HASH_SIZE)
    val codes = IntArray(HASH_SIZE)
    var codeSize = minCodeSize + 1
    var next = end + 1
    var buffer = 0
    var bits = 0

    fun emit(code: Int) {
      buffer = buffer or (code shl bits)
      bits += codeSize
      while (bits >= 8) {
        output.write(buffer and 255)
        buffer = buffer ushr 8
        bits -= 8
      }
    }

    fun reset() {
      keys.fill(-1)
      codeSize = minCodeSize + 1
      next = end + 1
    }

    reset()
    emit(clear)
    var prefix = indices[0].toInt() and 255
    for (i in 1 until indices.size) {
      val byte = indices[i].toInt() and 255
      val key = (prefix shl 8) or byte
      var slot = ((byte shl 5) xor prefix) % HASH_SIZE
      var found = -1
      while (keys[slot] != -1) {
        if (keys[slot] == key) {
          found = codes[slot]
          break
        }
        slot = (slot + 1) % HASH_SIZE
      }
      if (found != -1) {
        prefix = found
        continue
      }
      emit(prefix)
      if (next < MAX_CODES) {
        keys[slot] = key
        codes[slot] = next
        if (next == 1 shl codeSize) codeSize++
        next++
      } else {
        emit(clear)
        reset()
      }
      prefix = byte
    }
    emit(prefix)
    emit(end)
    if (bits > 0) output.write(buffer and 255)
    return output.toByteArray()
  }
}
