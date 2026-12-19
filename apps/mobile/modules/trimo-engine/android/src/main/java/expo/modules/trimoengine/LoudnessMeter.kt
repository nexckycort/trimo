package expo.modules.trimoengine

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin

class LoudnessReading(
  val integratedLufs: Double?,
  val truePeakDbtp: Double?,
  val loudnessRangeLu: Double? = null,
  val momentary: DoubleArray = DoubleArray(0),
)

class LoudnessMeter(private val channels: Int, rate: Double) {
  private val weights = WEIGHTS[channels]
  private val hopFrames = floor(rate / 10 + 0.5).toInt()
  private val shelves = Array(channels) { LoudnessFilter(SHELF_B, SHELF_A, rate) }
  private val highPasses = Array(channels) { LoudnessFilter(HIGH_PASS_B, HIGH_PASS_A, rate) }
  private val peaks = Array(channels) { TruePeak() }
  private val hops = DoubleArray(HOP_CAPACITY)
  private val blocks = ArrayList<Double>()
  private val shortTerm = ArrayList<Double>()
  private val momentary = ArrayList<Double>()
  private var hopCount = 0
  private var frameCount = 0
  private var power = 0.0

  fun add(samples: FloatArray, length: Int) {
    var offset = 0
    while (offset + channels <= length) {
      for (channel in 0 until channels) {
        val sample = samples[offset + channel]
        peaks[channel].add(sample)
        if (weights != null) {
          val filtered = highPasses[channel].process(shelves[channel].process(sample.toDouble()))
          power += weights[channel] * filtered * filtered
        }
      }
      offset += channels
      if (++frameCount < hopFrames) continue
      hops[hopCount++ % HOP_CAPACITY] = power
      recordBlock()
      recordShortTerm()
      frameCount = 0
      power = 0.0
    }
  }

  fun finish(): LoudnessReading {
    val integrated = gated(blocks, 10.0)
    val range = gated(shortTerm, 100.0).sorted()
    val peak = peaks.maxOf { it.finish() }
    return LoudnessReading(
      if (integrated.isEmpty()) null else -0.691 + 10 * log10(average(integrated)),
      if (peak > 0) 20 * log10(peak) else null,
      if (range.isEmpty()) null else 10 * log10(percentile(range, 0.95) / percentile(range, 0.1)),
      momentary.toDoubleArray(),
    )
  }

  private fun recordBlock() {
    if (hopCount < BLOCK_HOPS) {
      momentary.add(0.0)
      return
    }
    var sum = 0.0
    for (i in 1..BLOCK_HOPS) sum += hops[(hopCount - i) % HOP_CAPACITY]
    val mean = sum / (hopFrames * BLOCK_HOPS)
    if (mean >= ABSOLUTE_GATE) blocks.add(mean)
    momentary.add(if (mean >= ABSOLUTE_GATE) mean else 0.0)
  }

  private fun recordShortTerm() {
    if (hopCount < SHORT_TERM_HOPS) return
    var sum = 0.0
    for (i in 1..SHORT_TERM_HOPS) sum += hops[(hopCount - i) % HOP_CAPACITY]
    val mean = sum / (hopFrames * SHORT_TERM_HOPS)
    if (mean >= ABSOLUTE_GATE) shortTerm.add(mean)
  }

  private fun percentile(sorted: List<Double>, fraction: Double) =
    sorted[floor((sorted.size - 1) * fraction + 0.5).toInt()]

  private fun gated(values: List<Double>, ratio: Double): List<Double> {
    if (values.isEmpty()) return values
    val threshold = average(values) / ratio
    return values.filter { it >= threshold }
  }

  private fun average(values: List<Double>) = values.sum() / values.size

  private companion object {
    const val HOP_CAPACITY = 30
    const val BLOCK_HOPS = 4
    const val SHORT_TERM_HOPS = 30
    val ABSOLUTE_GATE = 10.0.pow((-70 + 0.691) / 10)
    val SHELF_B = doubleArrayOf(1.53512485958697, -2.69169618940638, 1.19839281085285)
    val SHELF_A = doubleArrayOf(1.0, -1.69065929318241, 0.73248077421585)
    val HIGH_PASS_B = doubleArrayOf(1.0, -2.0, 1.0)
    val HIGH_PASS_A = doubleArrayOf(1.0, -1.99004745483398, 0.99007225036621)
    val WEIGHTS = mapOf(
      1 to doubleArrayOf(1.0),
      2 to doubleArrayOf(1.0, 1.0),
      6 to doubleArrayOf(1.0, 1.0, 1.0, 0.0, 1.41, 1.41),
      8 to doubleArrayOf(1.0, 1.0, 1.0, 0.0, 1.41, 1.41, 1.41, 1.41),
    )
  }
}

private class LoudnessFilter(b: DoubleArray, a: DoubleArray, rate: Double) {
  private val b0: Double
  private val b1: Double
  private val b2: Double
  private val a1: Double
  private val a2: Double
  private var z1 = 0.0
  private var z2 = 0.0

  init {
    val plus = 1 + rate / 48_000
    val minus = 1 - rate / 48_000
    fun remap(t: DoubleArray) = doubleArrayOf(
      t[0] * plus * plus + t[1] * plus * minus + t[2] * minus * minus,
      2 * (t[0] + t[2]) * plus * minus + t[1] * (plus * plus + minus * minus),
      t[0] * minus * minus + t[1] * plus * minus + t[2] * plus * plus,
    )
    val rb = remap(b)
    val ra = remap(a)
    b0 = rb[0] / ra[0]
    b1 = rb[1] / ra[0]
    b2 = rb[2] / ra[0]
    a1 = ra[1] / ra[0]
    a2 = ra[2] / ra[0]
  }

  fun process(sample: Double): Double {
    val weighted = b0 * sample + z1
    z1 = b1 * sample - a1 * weighted + z2
    z2 = b2 * sample - a2 * weighted
    return weighted
  }
}

private class TruePeak {
  private val history = FloatArray(TAPS * 2)
  private val phase0 = PHASES[0]
  private val phase1 = PHASES[1]
  private val phase2 = PHASES[2]
  private var cursor = 0
  private var peak = 0.0

  fun add(sample: Float) {
    history[cursor] = sample
    history[cursor + TAPS] = sample
    cursor = (cursor + 1) and MASK
    val direct = abs(sample).toDouble()
    if (direct > peak) peak = direct
    var interpolated0 = 0.0
    var interpolated1 = 0.0
    var interpolated2 = 0.0
    for (i in 0 until TAPS) {
      val value = history[cursor + i]
      interpolated0 += phase0[i] * value
      interpolated1 += phase1[i] * value
      interpolated2 += phase2[i] * value
    }
    val peak0 = abs(interpolated0)
    if (peak0 > peak) peak = peak0
    val peak1 = abs(interpolated1)
    if (peak1 > peak) peak = peak1
    val peak2 = abs(interpolated2)
    if (peak2 > peak) peak = peak2
  }

  fun finish(): Double {
    repeat(TAPS) { add(0f) }
    return peak
  }

  private companion object {
    const val TAPS = 16
    const val MASK = TAPS - 1
    val PHASES = listOf(0.25, 0.5, 0.75).map { fraction ->
      val coefficients = DoubleArray(TAPS) { index ->
        val x = index - (TAPS / 2 - 1) - fraction
        val sinc = sin(PI * x) / (PI * x)
        sinc * (0.42 + 0.5 * cos(PI * x / 8) + 0.08 * cos(PI * x / 4))
      }
      val gain = coefficients.sum()
      DoubleArray(TAPS) { coefficients[it] / gain }
    }
  }
}
