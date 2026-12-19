package expo.modules.trimoengine

import java.io.Closeable
import java.io.File
import java.io.OutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

class GifEncoder(
  private val width: Int,
  private val height: Int,
  private val delays: List<Int>,
  spill: File,
) : Closeable {
  private val histogram = IntArray(GifQuantizer.BINS)
  private val frames = RandomAccessFile(spill, "rw").apply { setLength(0) }
  private val frameBytes = width * height * 2
  private val scratch = ByteBuffer.allocate(frameBytes).order(ByteOrder.nativeOrder())
  private var frameCount = 0

  fun addFrame(argb: IntArray) {
    require(argb.size == width * height) { "GIF frame does not match the picture size" }
    val packed = GifQuantizer.quantizeFrame(argb, histogram)
    scratch.clear()
    scratch.asShortBuffer().put(packed)
    frames.write(scratch.array(), 0, frameBytes)
    frameCount++
  }

  fun finish(out: OutputStream) {
    require(frameCount > 0) { "A GIF needs a frame" }
    val palette = GifQuantizer.buildPalette(histogram, PALETTE_COLORS)
    val lookup = GifQuantizer.paletteLookup(histogram, palette)
    out.write(header(palette))
    frames.seek(0)
    var previous: ByteArray? = null
    val packed = ShortArray(width * height)
    for (index in 0 until frameCount) {
      frames.readFully(scratch.array(), 0, frameBytes)
      scratch.clear()
      scratch.asShortBuffer().get(packed)
      val indices = ByteArray(packed.size) { lookup[packed[it].toInt()] }
      out.write(frameBlock(indices, previous, delays[index.coerceAtMost(delays.size - 1)]))
      previous = indices
    }
    out.write(0x3b)
  }

  override fun close() {
    frames.close()
  }

  private fun header(palette: List<IntArray>): ByteArray {
    val out = ByteBuffer.allocate(HEADER_BYTES).order(ByteOrder.LITTLE_ENDIAN)
    out.put("GIF89a".toByteArray())
    out.putShort(width.toShort())
    out.putShort(height.toShort())
    out.put(0xf7.toByte())
    out.put(0)
    out.put(0)
    val table = ByteArray(256 * 3)
    palette.forEachIndexed { index, color -> color.forEachIndexed { channel, value -> table[index * 3 + channel] = value.toByte() } }
    out.put(table)
    out.put(0x21)
    out.put(0xff.toByte())
    out.put(11)
    out.put("NETSCAPE2.0".toByteArray())
    out.put(3)
    out.put(1)
    out.put(0)
    out.put(0)
    out.put(0)
    return out.array()
  }

  private fun frameBlock(indices: ByteArray, previous: ByteArray?, delay: Int): ByteArray {
    val box = if (previous != null) changedBox(indices, previous) else Box(0, 0, width, height)
    val data = GifLzw.encode(cropped(indices, previous, box), MIN_CODE_SIZE)
    val out = ByteArray(BLOCK_HEAD_BYTES + data.size + (data.size + 254) / 255 + 1)
    val head = ByteBuffer.wrap(out).order(ByteOrder.LITTLE_ENDIAN)
    head.put(0x21)
    head.put(0xf9.toByte())
    head.put(4)
    head.put(((1 shl 2) or (if (previous != null) 1 else 0)).toByte())
    head.putShort(delay.toShort())
    head.put(TRANSPARENT.toByte())
    head.put(0)
    head.put(0x2c)
    head.putShort(box.left.toShort())
    head.putShort(box.top.toShort())
    head.putShort(box.width.toShort())
    head.putShort(box.height.toShort())
    head.put(0)
    head.put(MIN_CODE_SIZE.toByte())
    var to = BLOCK_HEAD_BYTES
    var at = 0
    while (at < data.size) {
      val length = minOf(255, data.size - at)
      out[to] = length.toByte()
      data.copyInto(out, to + 1, at, at + length)
      to += length + 1
      at += length
    }
    return out
  }

  private class Box(val left: Int, val top: Int, val width: Int, val height: Int)

  private fun changedBox(indices: ByteArray, previous: ByteArray): Box {
    var left = width
    var top = height
    var right = -1
    var bottom = -1
    for (y in 0 until height) {
      for (x in 0 until width) {
        if (indices[y * width + x] == previous[y * width + x]) continue
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        bottom = y
      }
    }
    if (right < 0) return Box(0, 0, 1, 1)
    return Box(left, top, right - left + 1, bottom - top + 1)
  }

  private fun cropped(indices: ByteArray, previous: ByteArray?, box: Box): ByteArray {
    val out = ByteArray(box.width * box.height)
    for (y in 0 until box.height) {
      for (x in 0 until box.width) {
        val at = (box.top + y) * width + box.left + x
        out[y * box.width + x] = if (previous != null && indices[at] == previous[at]) TRANSPARENT.toByte() else indices[at]
      }
    }
    return out
  }

  private companion object {
    const val TRANSPARENT = 255
    const val PALETTE_COLORS = 255
    const val MIN_CODE_SIZE = 8
    const val HEADER_BYTES = 6 + 4 + 3 + 768 + 19
    const val BLOCK_HEAD_BYTES = 19
  }
}
