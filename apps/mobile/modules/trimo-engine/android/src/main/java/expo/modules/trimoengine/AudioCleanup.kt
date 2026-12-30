package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

private object Cleanup {
  const val CONTROL_FRAMES = 32
  val NOISE_SPLITS_HZ = doubleArrayOf(250.0, 1000.0, 3000.0, 6000.0)
  const val NOISE_MAX_SPLIT_RATIO = 0.45
  const val NOISE_DEPTH_DB = 24.0
  const val NOISE_ENVELOPE_MS = 20.0
  const val NOISE_WARMUP_MS = 60.0
  const val NOISE_FLOOR_RISE_DB_PER_S = 4.0
  const val NOISE_FLOOR_MIN_POWER = 1e-9
  const val NOISE_CLOSED_DB = 4.0
  const val NOISE_OPEN_DB = 10.0
  const val NOISE_ATTACK_MS = 5.0
  const val NOISE_RELEASE_MS = 150.0
  const val VOICE_HIGHPASS_HZ = 80.0
  val VOICE_HIGHPASS_Q = sqrt(0.5)
  const val VOICE_PRESENCE_HZ = 3200.0
  const val VOICE_PRESENCE_DB = 3.0
  const val VOICE_PRESENCE_Q = 0.9
  const val VOICE_THRESHOLD_DB = -18.0
  const val VOICE_RATIO = 2.0
  const val VOICE_KNEE_DB = 6.0
  const val VOICE_ATTACK_MS = 10.0
  const val VOICE_RELEASE_MS = 150.0
  const val VOICE_MAKEUP_DB = 2.0
}

private class Biquad {
  private var b0 = 1.0
  private var b1 = 0.0
  private var b2 = 0.0
  private var a1 = 0.0
  private var a2 = 0.0
  private var z1 = 0.0
  private var z2 = 0.0

  fun tick(x: Double): Double {
    val y = b0 * x + z1
    z1 = b1 * x - a1 * y + z2
    z2 = b2 * x - a2 * y
    return y
  }

  fun lowpass(rate: Double, hz: Double, q: Double): Biquad {
    val w = 2 * PI * hz / rate
    val c = cos(w)
    val alpha = sin(w) / (2 * q)
    return set((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha)
  }

  fun highpass(rate: Double, hz: Double, q: Double): Biquad {
    val w = 2 * PI * hz / rate
    val c = cos(w)
    val alpha = sin(w) / (2 * q)
    return set((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha)
  }

  fun peaking(rate: Double, hz: Double, q: Double, gainDb: Double): Biquad {
    val w = 2 * PI * hz / rate
    val c = cos(w)
    val alpha = sin(w) / (2 * q)
    val a = 10.0.pow(gainDb / 40)
    return set(1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a)
  }

  private fun set(nb0: Double, nb1: Double, nb2: Double, a0: Double, na1: Double, na2: Double): Biquad {
    b0 = nb0 / a0
    b1 = nb1 / a0
    b2 = nb2 / a0
    a1 = na1 / a0
    a2 = na2 / a0
    return this
  }
}

private class NoiseReduction(rate: Double, amount: Double) {
  private val splits = Cleanup.NOISE_SPLITS_HZ.filter { it < rate * Cleanup.NOISE_MAX_SPLIT_RATIO }
  private val bands = splits.size + 1
  private val lowLeft = splits.map { Biquad().lowpass(rate, it, sqrt(0.5)) }
  private val lowRight = splits.map { Biquad().lowpass(rate, it, sqrt(0.5)) }
  private val bandLeft = DoubleArray(bands)
  private val bandRight = DoubleArray(bands)
  private val power = DoubleArray(bands)
  private val floor = DoubleArray(bands) { Double.POSITIVE_INFINITY }
  private val goal = DoubleArray(bands) { 1.0 }
  private val gain = DoubleArray(bands) { 1.0 }
  private val step = DoubleArray(bands)
  private val controlSeconds = Cleanup.CONTROL_FRAMES / rate
  private val envelope = 1 - exp(-1 / (rate * (Cleanup.NOISE_ENVELOPE_MS / 1000)))
  private val attack = 1 - exp(-controlSeconds / (Cleanup.NOISE_ATTACK_MS / 1000))
  private val release = 1 - exp(-controlSeconds / (Cleanup.NOISE_RELEASE_MS / 1000))
  private val rise = 10.0.pow(Cleanup.NOISE_FLOOR_RISE_DB_PER_S * controlSeconds / 10)
  private val depthDb = Cleanup.NOISE_DEPTH_DB * amount
  private var phase = 0
  private var warmup = Math.ceil(rate * (Cleanup.NOISE_WARMUP_MS / 1000) / Cleanup.CONTROL_FRAMES).toInt()

  var outLeft = 0.0
  var outRight = 0.0

  fun tick(left: Double, right: Double) {
    var restLeft = left
    var restRight = right
    for (split in splits.indices) {
      val lowL = lowLeft[split].tick(restLeft)
      val lowR = lowRight[split].tick(restRight)
      bandLeft[split] = lowL
      bandRight[split] = lowR
      restLeft -= lowL
      restRight -= lowR
    }
    bandLeft[bands - 1] = restLeft
    bandRight[bands - 1] = restRight
    var sumLeft = 0.0
    var sumRight = 0.0
    for (band in 0 until bands) {
      val bl = bandLeft[band]
      val br = bandRight[band]
      val mid = 0.5 * (bl + br)
      power[band] += envelope * (mid * mid - power[band])
      gain[band] += step[band]
      sumLeft += gain[band] * bl
      sumRight += gain[band] * br
    }
    outLeft = sumLeft
    outRight = sumRight
    if (++phase == Cleanup.CONTROL_FRAMES) {
      phase = 0
      control()
    }
  }

  private fun control() {
    if (warmup > 0) {
      warmup--
      for (band in 0 until bands) floor[band] = max(Cleanup.NOISE_FLOOR_MIN_POWER, power[band])
      return
    }
    for (band in 0 until bands) {
      val level = power[band]
      val tracked = max(Cleanup.NOISE_FLOOR_MIN_POWER, min(level, floor[band] * rise))
      floor[band] = tracked
      val aboveDb = 10 * log10(max(level, 1e-30) / tracked)
      val open = ((aboveDb - Cleanup.NOISE_CLOSED_DB) / (Cleanup.NOISE_OPEN_DB - Cleanup.NOISE_CLOSED_DB)).coerceIn(0.0, 1.0)
      val target = 10.0.pow(-(depthDb * (1 - open)) / 20)
      val previous = goal[band]
      val next = previous + (target - previous) * (if (target > previous) attack else release)
      goal[band] = next
      step[band] = (next - gain[band]) / Cleanup.CONTROL_FRAMES
    }
  }
}

private class EnhanceVoice(rate: Double) {
  private val highLeft = Biquad().highpass(rate, Cleanup.VOICE_HIGHPASS_HZ, Cleanup.VOICE_HIGHPASS_Q)
  private val highRight = Biquad().highpass(rate, Cleanup.VOICE_HIGHPASS_HZ, Cleanup.VOICE_HIGHPASS_Q)
  private val presenceLeft = Biquad().peaking(rate, Cleanup.VOICE_PRESENCE_HZ, Cleanup.VOICE_PRESENCE_Q, Cleanup.VOICE_PRESENCE_DB)
  private val presenceRight = Biquad().peaking(rate, Cleanup.VOICE_PRESENCE_HZ, Cleanup.VOICE_PRESENCE_Q, Cleanup.VOICE_PRESENCE_DB)
  private val attack = 1 - exp(-1 / (rate * (Cleanup.VOICE_ATTACK_MS / 1000)))
  private val release = 1 - exp(-1 / (rate * (Cleanup.VOICE_RELEASE_MS / 1000)))
  private val slope = 1 - 1 / Cleanup.VOICE_RATIO
  private val makeup = 10.0.pow(Cleanup.VOICE_MAKEUP_DB / 20)
  private var level = 0.0
  private var gain = makeup
  private var step = 0.0
  private var phase = 0

  var outLeft = 0.0
  var outRight = 0.0

  fun tick(left: Double, right: Double) {
    val l = presenceLeft.tick(highLeft.tick(left))
    val r = presenceRight.tick(highRight.tick(right))
    val peak = max(abs(l), abs(r))
    level += (peak - level) * (if (peak > level) attack else release)
    gain += step
    outLeft = l * gain
    outRight = r * gain
    if (++phase == Cleanup.CONTROL_FRAMES) {
      phase = 0
      control()
    }
  }

  private fun control() {
    val over = 20 * log10(max(level, 1e-9)) - Cleanup.VOICE_THRESHOLD_DB
    val reduction = when {
      2 * over < -Cleanup.VOICE_KNEE_DB -> 0.0
      2 * over <= Cleanup.VOICE_KNEE_DB -> slope * (over + Cleanup.VOICE_KNEE_DB / 2).pow(2) / (2 * Cleanup.VOICE_KNEE_DB)
      else -> slope * over
    }
    step = (makeup * 10.0.pow(-reduction / 20) - gain) / Cleanup.CONTROL_FRAMES
  }
}

private class VoiceChannel(rate: Double, profile: VoiceProfile) {
  private val high = Biquad().highpass(rate, profile.highpass, sqrt(0.5))
  private val peak = Biquad().peaking(rate, min(rate * 0.42, profile.peak), 0.85, profile.gainDb)
  private val low = Biquad().lowpass(rate, min(rate * 0.45, profile.lowpass), sqrt(0.5))
  private val drive = profile.drive

  fun tick(sample: Double): Double {
    val x = peak.tick(high.tick(sample))
    return low.tick(if (drive == 0.0) x else x * (1 + drive * 0.35) / (1 + drive * abs(x)))
  }
}

@OptIn(UnstableApi::class)
class CleanupProcessor(private val noiseReduction: Float, private val enhance: Boolean, private val profile: VoiceProfile? = null) : BaseAudioProcessor() {
  private var leftFilter: VoiceChannel? = null
  private var rightFilter: VoiceChannel? = null
  private var noise: NoiseReduction? = null
  private var voice: EnhanceVoice? = null
  private var float = false
  private var stereo = false

  override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
    val supported = (inputAudioFormat.encoding == C.ENCODING_PCM_16BIT || inputAudioFormat.encoding == C.ENCODING_PCM_FLOAT) &&
      inputAudioFormat.channelCount in 1..2
    if (!supported) return AudioProcessor.AudioFormat.NOT_SET
    float = inputAudioFormat.encoding == C.ENCODING_PCM_FLOAT
    stereo = inputAudioFormat.channelCount == 2
    return inputAudioFormat
  }

  override fun onFlush() {
    val rate = inputAudioFormat.sampleRate.toDouble()
    noise = if (noiseReduction > 0f) NoiseReduction(rate, noiseReduction.toDouble().coerceIn(0.0, 1.0)) else null
    leftFilter = profile?.let { VoiceChannel(rate, it) }
    rightFilter = profile?.let { VoiceChannel(rate, it) }
    voice = if (enhance) EnhanceVoice(rate) else null
  }

  override fun onReset() {
    noise = null
    leftFilter = null
    rightFilter = null
    voice = null
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val channels = if (stereo) 2 else 1
    val frameBytes = channels * (if (float) 4 else 2)
    val frames = inputBuffer.remaining() / frameBytes
    val output = replaceOutputBuffer(frames * frameBytes)
    repeat(frames) {
      var left = read(inputBuffer)
      var right = if (stereo) read(inputBuffer) else left
      noise?.let {
        it.tick(left, right)
        left = it.outLeft
        right = it.outRight
      }
      voice?.let {
        it.tick(left, right)
        left = it.outLeft
        right = it.outRight
      }
      write(output, leftFilter?.tick(left) ?: left)
      if (stereo) write(output, rightFilter?.tick(right) ?: right)
    }
    output.flip()
  }

  private fun read(buffer: ByteBuffer): Double =
    if (float) buffer.getFloat().toDouble() else buffer.getShort() / 32768.0

  private fun write(buffer: ByteBuffer, value: Double) {
    if (float) buffer.putFloat(value.toFloat())
    else buffer.putShort((value * 32768.0).roundToInt().coerceIn(-32768, 32767).toShort())
  }
}
