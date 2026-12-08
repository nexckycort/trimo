package expo.modules.trimoengine

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sqrt

class LumaPyramid(width: Int, height: Int) {
  val widths: IntArray
  val heights: IntArray
  val pixels: Array<FloatArray>
  val gradX: Array<FloatArray>
  val gradY: Array<FloatArray>

  init {
    val sizes = generateSequence(width to height) { (w, h) -> (w / 2 to h / 2).takeIf { (it.first) >= MIN_SIDE && it.second >= MIN_SIDE } }
      .take(MAX_LEVELS)
      .toList()
    widths = IntArray(sizes.size) { sizes[it].first }
    heights = IntArray(sizes.size) { sizes[it].second }
    pixels = Array(sizes.size) { FloatArray(widths[it] * heights[it]) }
    gradX = Array(sizes.size) { FloatArray(widths[it] * heights[it]) }
    gradY = Array(sizes.size) { FloatArray(widths[it] * heights[it]) }
  }

  val levels get() = widths.size

  fun build() {
    for (level in 1 until levels) halve(level)
    for (level in 0 until levels) gradients(level)
  }

  private fun halve(level: Int) {
    val source = pixels[level - 1]
    val sourceWidth = widths[level - 1]
    val target = pixels[level]
    val width = widths[level]
    for (y in 0 until heights[level]) {
      val top = 2 * y * sourceWidth
      val bottom = top + sourceWidth
      for (x in 0 until width) {
        val left = 2 * x
        target[y * width + x] = 0.25f * (source[top + left] + source[top + left + 1] + source[bottom + left] + source[bottom + left + 1])
      }
    }
  }

  private fun gradients(level: Int) {
    val image = pixels[level]
    val gx = gradX[level]
    val gy = gradY[level]
    val width = widths[level]
    val height = heights[level]
    for (y in 1 until height - 1) {
      for (x in 1 until width - 1) {
        val index = y * width + x
        gx[index] = 0.5f * (image[index + 1] - image[index - 1])
        gy[index] = 0.5f * (image[index + width] - image[index - width])
      }
    }
  }

  private companion object {
    const val MIN_SIDE = 16
    const val MAX_LEVELS = 4
  }
}

class MotionEstimator(val width: Int, val height: Int) {
  private var previous = LumaPyramid(width, height)
  private var current = LumaPyramid(width, height)
  private var hasPrevious = false
  private val params = DoubleArray(PARAMS)
  private val last = DoubleArray(PARAMS)
  private val normal = DoubleArray(PARAMS * PARAMS)
  private val rhs = DoubleArray(PARAMS)
  private val step = DoubleArray(PARAMS)
  private var meanError = 0.0
  private var used = 0
  private var sampled = 0
  private var inliers = 0

  var confidence = 0f
    private set
  var cut = false
    private set

  val frame: FloatArray get() = current.pixels[0]

  fun reset() {
    hasPrevious = false
    last.fill(0.0)
  }

  fun estimate(out: FloatArray): Boolean {
    normalize(current.pixels[0])
    current.build()
    val found = hasPrevious && solve()
    val share = inlierShare()
    val trusted = found && share >= CUT_SHARE
    cut = hasPrevious && !trusted && isCut()
    confidence = if (trusted) share.toFloat() else if (hasPrevious) 0f else 1f
    if (trusted) {
      val a = 1 + params[0]
      out[0] = (params[2] / width).toFloat()
      out[1] = (params[3] / height).toFloat()
      out[2] = atan2(params[1], a).toFloat()
      out[3] = hypot(a, params[1]).toFloat()
      params.copyInto(last)
    } else {
      out[0] = 0f
      out[1] = 0f
      out[2] = 0f
      out[3] = 1f
      last.fill(0.0)
    }
    val swap = previous
    previous = current
    current = swap
    hasPrevious = true
    return trusted
  }

  private fun inlierShare() = if (used == 0) 0.0 else inliers.toDouble() / used

  private fun isCut(): Boolean {
    params.fill(0.0)
    error(0)
    return used >= sampled * MIN_TEXTURED && used >= MIN_PIXELS && inlierShare() < CUT_SHARE
  }

  private fun normalize(image: FloatArray) {
    var sum = 0.0
    var squares = 0.0
    for (value in image) {
      sum += value
      squares += value * value
    }
    val mean = sum / image.size
    val deviation = sqrt(max(squares / image.size - mean * mean, 0.0))
    if (deviation < MIN_DEVIATION) return
    val scale = (NORMAL_DEVIATION / deviation).toFloat()
    val shift = (NORMAL_MEAN - mean * scale).toFloat()
    for (index in image.indices) image[index] = image[index] * scale + shift
  }

  private fun solve(): Boolean {
    val coarsest = previous.levels - 1
    params.fill(0.0)
    val still = error(coarsest)
    toLevel(last, coarsest)
    val moving = error(coarsest)
    if (still <= moving) params.fill(0.0)
    for (level in coarsest downTo 0) {
      if (level < coarsest) {
        params[2] *= previous.widths[level].toDouble() / previous.widths[level + 1]
        params[3] *= previous.heights[level].toDouble() / previous.heights[level + 1]
      }
      val iterations = if (level == coarsest) COARSE_ITERATIONS else FINE_ITERATIONS
      val stride = if (level == 0) FINEST_STRIDE else 1
      meanError = INITIAL_ERROR
      for (iteration in 0 until iterations) {
        if (!iterate(level, stride)) return false
        if (converged()) break
      }
    }
    if (!params.all { it.isFinite() }) return false
    preferUnitScale()
    return used >= sampled * MIN_TEXTURED && used >= MIN_PIXELS && meanError <= MAX_MEAN_ERROR
  }

  private fun preferUnitScale() {
    val scaled = error(0)
    val a = params[0]
    val b = params[1]
    val scale = hypot(1 + a, b)
    params[0] = (1 + a) / scale - 1
    params[1] = b / scale
    if (error(0) <= scaled * (1 + SCALE_GAIN)) return
    params[0] = a
    params[1] = b
    error(0)
  }

  private fun toLevel(source: DoubleArray, level: Int) {
    source.copyInto(params)
    params[2] *= previous.widths[level].toDouble() / width
    params[3] *= previous.heights[level].toDouble() / height
    params[4] = 0.0
    params[5] = 0.0
  }

  private fun error(level: Int): Double {
    accumulate(level, if (level == 0) FINEST_STRIDE else 1, false)
    return if (used == 0) Double.MAX_VALUE else meanError
  }

  private fun iterate(level: Int, stride: Int): Boolean {
    accumulate(level, stride, true)
    if (used < MIN_PIXELS) return false
    if (level > 0) {
      for (index in 0 until PARAMS) symmetric(index, GAIN, 0.0)
      normal[GAIN * PARAMS + GAIN] = 1.0
      rhs[GAIN] = 0.0
    }
    for (index in 0 until PARAMS) normal[index * PARAMS + index] *= 1 + DAMPING
    if (!solveLinear()) return false
    for (index in 0 until PARAMS) params[index] += step[index]
    return true
  }

  private fun converged() =
    abs(step[0]) < MIN_STEP_LINEAR && abs(step[1]) < MIN_STEP_LINEAR && abs(step[2]) < MIN_STEP_PIXELS && abs(step[3]) < MIN_STEP_PIXELS

  private fun accumulate(level: Int, stride: Int, normalEquations: Boolean) {
    val image0 = previous.pixels[level]
    val gx0 = previous.gradX[level]
    val gy0 = previous.gradY[level]
    val image1 = current.pixels[level]
    val width = previous.widths[level]
    val height = previous.heights[level]
    val centerX = (width - 1) / 2.0
    val centerY = (height - 1) / 2.0
    val a = 1 + params[0]
    val b = params[1]
    val tx = params[2]
    val ty = params[3]
    val beta = params[4]
    val gain = 1 + params[5]
    val threshold = max(MIN_HUBER, HUBER_SCALE * meanError)
    val maxX = width - 1.0
    val maxY = height - 1.0
    var h00 = 0.0; var h01 = 0.0; var h02 = 0.0; var h03 = 0.0; var h04 = 0.0; var h05 = 0.0
    var h11 = 0.0; var h12 = 0.0; var h13 = 0.0; var h14 = 0.0; var h15 = 0.0
    var h22 = 0.0; var h23 = 0.0; var h24 = 0.0; var h25 = 0.0
    var h33 = 0.0; var h34 = 0.0; var h35 = 0.0
    var h44 = 0.0; var h45 = 0.0
    var h55 = 0.0
    var r0 = 0.0; var r1 = 0.0; var r2 = 0.0; var r3 = 0.0; var r4 = 0.0; var r5 = 0.0
    var errorSum = 0.0
    var count = 0
    var inlierCount = 0
    var total = 0
    var y = 1
    while (y < height - 1) {
      val ry = y - centerY
      val borderY = abs(ry) / centerY
      var x = 1
      while (x < width - 1) {
        val index = y * width + x
        val gx = gain * gx0[index]
        val gy = gain * gy0[index]
        total++
        val rx = x - centerX
        val wx = centerX + a * rx - b * ry + tx
        val wy = centerY + b * rx + a * ry + ty
        if (gx * gx + gy * gy >= MIN_GRADIENT && wx >= 0 && wy >= 0 && wx < maxX && wy < maxY) {
          val ix = wx.toInt()
          val iy = wy.toInt()
          val fx = wx - ix
          val fy = wy - iy
          val at = iy * width + ix
          val top = image1[at] + fx * (image1[at + 1] - image1[at])
          val bottom = image1[at + width] + fx * (image1[at + width + 1] - image1[at + width])
          val i0 = image0[index].toDouble()
          val error = top + fy * (bottom - top) - gain * i0 - beta
          val magnitude = abs(error)
          errorSum += magnitude
          if (magnitude <= INLIER_ERROR) inlierCount++
          count++
          if (normalEquations) {
            val border = BORDER_BASE + (1 - BORDER_BASE) * max(abs(rx) / centerX, borderY)
            val weight = border * if (magnitude <= threshold) 1.0 else threshold / magnitude
            val j0 = gx * rx + gy * ry
            val j1 = gy * rx - gx * ry
            val we = weight * error
            h00 += weight * j0 * j0; h01 += weight * j0 * j1; h02 += weight * j0 * gx; h03 += weight * j0 * gy; h04 -= weight * j0; h05 -= weight * j0 * i0
            h11 += weight * j1 * j1; h12 += weight * j1 * gx; h13 += weight * j1 * gy; h14 -= weight * j1; h15 -= weight * j1 * i0
            h22 += weight * gx * gx; h23 += weight * gx * gy; h24 -= weight * gx; h25 -= weight * gx * i0
            h33 += weight * gy * gy; h34 -= weight * gy; h35 -= weight * gy * i0
            h44 += weight; h45 += weight * i0
            h55 += weight * i0 * i0
            r0 -= we * j0; r1 -= we * j1; r2 -= we * gx; r3 -= we * gy; r4 += we; r5 += we * i0
          }
        }
        x += stride
      }
      y += stride
    }
    used = count
    sampled = total
    inliers = inlierCount
    meanError = if (count == 0) INITIAL_ERROR else errorSum / count
    if (!normalEquations) return
    symmetric(0, 0, h00); symmetric(0, 1, h01); symmetric(0, 2, h02); symmetric(0, 3, h03); symmetric(0, 4, h04); symmetric(0, 5, h05)
    symmetric(1, 1, h11); symmetric(1, 2, h12); symmetric(1, 3, h13); symmetric(1, 4, h14); symmetric(1, 5, h15)
    symmetric(2, 2, h22); symmetric(2, 3, h23); symmetric(2, 4, h24); symmetric(2, 5, h25)
    symmetric(3, 3, h33); symmetric(3, 4, h34); symmetric(3, 5, h35)
    symmetric(4, 4, h44); symmetric(4, 5, h45)
    symmetric(5, 5, h55)
    rhs[0] = r0; rhs[1] = r1; rhs[2] = r2; rhs[3] = r3; rhs[4] = r4; rhs[5] = r5
  }

  private fun symmetric(row: Int, column: Int, value: Double) {
    normal[row * PARAMS + column] = value
    normal[column * PARAMS + row] = value
  }

  private fun solveLinear(): Boolean {
    for (column in 0 until PARAMS) {
      val pivot = normal[column * PARAMS + column]
      if (!(pivot > MIN_PIVOT)) return false
      val inverse = 1 / sqrt(pivot)
      for (row in column until PARAMS) normal[row * PARAMS + column] *= inverse
      for (next in column + 1 until PARAMS) {
        val factor = normal[next * PARAMS + column]
        for (row in next until PARAMS) normal[row * PARAMS + next] -= normal[row * PARAMS + column] * factor
      }
    }
    for (row in 0 until PARAMS) {
      var sum = rhs[row]
      for (column in 0 until row) sum -= normal[row * PARAMS + column] * step[column]
      step[row] = sum / normal[row * PARAMS + row]
    }
    for (row in PARAMS - 1 downTo 0) {
      var sum = step[row]
      for (column in row + 1 until PARAMS) sum -= normal[column * PARAMS + row] * step[column]
      step[row] = sum / normal[row * PARAMS + row]
    }
    return step.all { it.isFinite() }
  }

  private companion object {
    const val PARAMS = 6
    const val GAIN = 5
    const val MIN_DEVIATION = 2.0
    const val NORMAL_DEVIATION = 48.0
    const val NORMAL_MEAN = 128.0
    const val COARSE_ITERATIONS = 12
    const val FINE_ITERATIONS = 5
    const val FINEST_STRIDE = 2
    const val MIN_GRADIENT = 4.0
    const val MIN_HUBER = 4.0
    const val HUBER_SCALE = 1.5
    const val INITIAL_ERROR = 20.0
    const val DAMPING = 1e-4
    const val MIN_PIVOT = 1e-9
    const val MIN_STEP_LINEAR = 2e-5
    const val MIN_STEP_PIXELS = 0.005
    const val MIN_TEXTURED = 0.05
    const val MIN_PIXELS = 24
    const val MAX_MEAN_ERROR = 40.0
    const val BORDER_BASE = 0.5
    const val SCALE_GAIN = 0.01
    const val INLIER_ERROR = 12.0
    const val CUT_SHARE = 0.2
  }
}
