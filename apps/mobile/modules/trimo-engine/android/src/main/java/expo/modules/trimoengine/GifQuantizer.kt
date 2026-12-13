package expo.modules.trimoengine

object GifQuantizer {
  const val BINS = 32_768

  fun packColor(r: Int, g: Int, b: Int) = ((r shr 3) shl 10) or ((g shr 3) shl 5) or (b shr 3)

  fun quantizeFrame(argb: IntArray, histogram: IntArray): ShortArray {
    val packed = ShortArray(argb.size)
    for (i in argb.indices) {
      val pixel = argb[i]
      val color = packColor((pixel shr 16) and 255, (pixel shr 8) and 255, pixel and 255)
      packed[i] = color.toShort()
      histogram[color]++
    }
    return packed
  }

  fun colorOf(color: Int) = intArrayOf(channel(color, 10), channel(color, 5), channel(color, 0))

  fun buildPalette(histogram: IntArray, size: Int): List<IntArray> {
    val used = (0 until BINS).filter { histogram[it] > 0 }
    if (used.size <= size) return used.map(::colorOf)
    val boxes = mutableListOf(Box(used, used.sumOf { histogram[it] }))
    while (boxes.size < size) {
      val index = splittable(boxes)
      if (index == -1) break
      val (low, high) = split(boxes[index], histogram)
      boxes[index] = low
      boxes.add(index + 1, high)
    }
    return boxes.map { average(it, histogram) }
  }

  fun paletteLookup(histogram: IntArray, palette: List<IntArray>): ByteArray {
    val lookup = ByteArray(BINS)
    for (color in 0 until BINS) {
      if (histogram[color] == 0) continue
      val (r, g, b) = colorOf(color)
      var best = 0
      var bestDistance = Long.MAX_VALUE
      palette.forEachIndexed { index, entry ->
        val dr = r - entry[0]
        val dg = g - entry[1]
        val db = b - entry[2]
        val distance = (2 * dr * dr + 4 * dg * dg + 3 * db * db).toLong()
        if (distance < bestDistance) {
          bestDistance = distance
          best = index
        }
      }
      lookup[color] = best.toByte()
    }
    return lookup
  }

  private class Box(val colors: List<Int>, val count: Int)

  private fun channel(color: Int, shift: Int): Int {
    val value = (color shr shift) and 31
    return (value shl 3) or (value shr 2)
  }

  private fun splittable(boxes: List<Box>): Int {
    var best = -1
    boxes.forEachIndexed { index, box ->
      if (box.colors.size < 2) return@forEachIndexed
      if (best == -1 || box.count > boxes[best].count) best = index
    }
    return best
  }

  private val SHIFTS = intArrayOf(10, 5, 0)
  private val WEIGHTS = intArrayOf(2, 4, 3)

  private fun split(box: Box, histogram: IntArray): Pair<Box, Box> {
    val shift = widestChannel(box.colors)
    val sorted = box.colors.sortedBy { (it shr shift) and 31 }
    var seen = 0
    var cut = 1
    for (i in 0 until sorted.size - 1) {
      seen += histogram[sorted[i]]
      cut = i + 1
      if (seen * 2 >= box.count) break
    }
    val low = sorted.subList(0, cut)
    val lowCount = low.sumOf { histogram[it] }
    return Box(low, lowCount) to Box(sorted.subList(cut, sorted.size), box.count - lowCount)
  }

  private fun widestChannel(colors: List<Int>): Int {
    val spans = SHIFTS.mapIndexed { index, shift ->
      var min = 31
      var max = 0
      for (color in colors) {
        val value = (color shr shift) and 31
        if (value < min) min = value
        if (value > max) max = value
      }
      (max - min) * WEIGHTS[index]
    }
    return SHIFTS[spans.indexOf(spans.max())]
  }

  private fun average(box: Box, histogram: IntArray): IntArray {
    var r = 0L
    var g = 0L
    var b = 0L
    for (color in box.colors) {
      val weight = histogram[color].toLong()
      val (cr, cg, cb) = colorOf(color)
      r += cr * weight
      g += cg * weight
      b += cb * weight
    }
    return intArrayOf(round(r, box.count), round(g, box.count), round(b, box.count))
  }

  private fun round(total: Long, count: Int) = Math.floor(total.toDouble() / count + 0.5).toInt()
}
