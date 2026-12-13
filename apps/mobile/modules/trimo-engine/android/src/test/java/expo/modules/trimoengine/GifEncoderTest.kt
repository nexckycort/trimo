package expo.modules.trimoengine

import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GifEncoderTest {
  private val cases = File("../fixtures/gif-parity.txt").readLines().filter { it.isNotBlank() }

  @Test
  fun `the fixture is there`() {
    assertEquals(2, cases.size)
  }

  @Test
  fun `the Kotlin encoder writes the same bytes as the TypeScript encoder`() {
    cases.forEach { line ->
      val fields = line.split("|")
      val width = fields[2].toInt()
      val height = fields[3].toInt()
      val delays = fields[4].split(",").map(String::toInt)
      val bytes = encode(fields[1], width, height, delays)
      assertEquals("${fields[1]} length", fields[5].toInt(), bytes.size)
      assertEquals("${fields[1]} digest", fields[6], MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) })
    }
  }

  @Test
  fun `a GIF starts with its header and ends with its trailer`() {
    val bytes = encode("gradient", 32, 24, List(6) { 7 })
    assertEquals("GIF89a", String(bytes, 0, 6))
    assertEquals(0x3b, bytes.last().toInt())
  }

  @Test
  fun `a stream longer than the code table decodes back through the table reset`() {
    val indices = ByteArray(20_000) { ((it * 2_654_435_761L) ushr 24).toByte() }
    val encoded = GifLzw.encode(indices, 8)
    assertTrue(encoded.size > indices.size / 4)
    assertEquals(indices.toList(), decode(encoded, 8, indices.size).toList())
  }

  private fun encode(name: String, width: Int, height: Int, delays: List<Int>): ByteArray {
    val spill = File.createTempFile("gif", ".tmp")
    try {
      val out = ByteArrayOutputStream()
      GifEncoder(width, height, delays, spill).use { encoder ->
        delays.indices.forEach { frame -> encoder.addFrame(pixels(name, width, height, frame)) }
        encoder.finish(out)
      }
      return out.toByteArray()
    } finally {
      spill.delete()
    }
  }

  private fun pixels(name: String, width: Int, height: Int, frame: Int): IntArray {
    if (name == "gradient") {
      return IntArray(width * height) { at ->
        val x = at % width
        val y = at / width
        rgb((x * 8 + frame * 20) and 255, (y * 10 + frame * 5) and 255, (((x xor y) * 9) + frame * 40) and 255)
      }
    }
    var state = 99
    val all = IntArray(2 * width * height) {
      state = state * 1_664_525 + 1_013_904_223
      rgb((state ushr 24) and 255, (state ushr 16) and 255, (state ushr 8) and 255)
    }
    return all.copyOfRange(frame * width * height, (frame + 1) * width * height)
  }

  private fun rgb(r: Int, g: Int, b: Int) = (255 shl 24) or (r shl 16) or (g shl 8) or b

  private fun decode(data: ByteArray, minCodeSize: Int, length: Int): ByteArray {
    val clear = 1 shl minCodeSize
    val end = clear + 1
    val table = ArrayList<ByteArray>()
    fun reset() {
      table.clear()
      repeat(clear) { table.add(byteArrayOf(it.toByte())) }
      table.add(ByteArray(0))
      table.add(ByteArray(0))
    }
    reset()
    val out = ByteArrayOutputStream()
    var codeSize = minCodeSize + 1
    var bitBuffer = 0L
    var bits = 0
    var previous: ByteArray? = null
    var at = 0
    while (out.size() < length) {
      while (bits < codeSize && at < data.size) {
        bitBuffer = bitBuffer or ((data[at++].toLong() and 255) shl bits)
        bits += 8
      }
      val code = (bitBuffer and ((1L shl codeSize) - 1)).toInt()
      bitBuffer = bitBuffer ushr codeSize
      bits -= codeSize
      if (code == clear) {
        reset()
        codeSize = minCodeSize + 1
        previous = null
        continue
      }
      if (code == end) break
      val entry = if (code < table.size) table[code] else previous!! + previous[0]
      out.write(entry)
      if (previous != null) table.add(previous + entry[0])
      previous = entry
      if (table.size == 1 shl codeSize && codeSize < 12) codeSize++
    }
    return out.toByteArray()
  }
}
