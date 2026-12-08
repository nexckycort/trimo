package expo.modules.trimoengine

import android.os.Process
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.cos
import kotlin.math.sin

class Stabilization(
  val zoom: Float,
  val timesUs: LongArray,
  val tx: FloatArray,
  val ty: FloatArray,
  val rotation: FloatArray,
  val scale: FloatArray,
) {
  fun sample(timeUs: Long, out: FloatArray) {
    val last = timesUs.size - 1
    if (last < 0) {
      out[0] = 0f
      out[1] = 0f
      out[2] = 0f
      out[3] = 1f
      return
    }
    val shownUs = timeUs + FRAME_TOLERANCE_US
    var low = 0
    var high = last + 1
    while (low < high) {
      val middle = (low + high) ushr 1
      if (timesUs[middle] > shownUs) high = middle else low = middle + 1
    }
    copy((low - 1).coerceAtLeast(0), out)
  }

  private fun copy(index: Int, out: FloatArray) {
    out[0] = tx[index]
    out[1] = ty[index]
    out[2] = rotation[index]
    out[3] = scale[index]
  }

  companion object {
    const val SUPPORTED_VERSION = 3
    const val FRAME_TOLERANCE_US = 2_000L

    fun of(
      zoom: Double,
      timesUs: LongArray,
      tx: FloatArray,
      ty: FloatArray,
      rotation: FloatArray,
      scale: FloatArray,
    ): Stabilization? {
      val count = timesUs.size
      val aligned = tx.size == count && ty.size == count && rotation.size == count && scale.size == count
      val ascending = (1 until count).all { timesUs[it] > timesUs[it - 1] } && timesUs.all { it >= 0 }
      val finite = zoom.isFinite() && zoom >= 1 &&
        listOf(tx, ty, rotation, scale).all { channel -> channel.all { it.isFinite() } } &&
        scale.all { it > 0f }
      if (!aligned || !ascending || !finite) return null
      return Stabilization(zoom.toFloat(), timesUs, tx, ty, rotation, scale)
    }

    fun parse(json: String): Stabilization? {
      val root = JSONObject(json)
      if (root.optInt("version") != SUPPORTED_VERSION) return null
      val times = root.getJSONArray("timesUs")
      return of(
        root.getDouble("zoom"),
        LongArray(times.length()) { times.getDouble(it).toLong() },
        root.getJSONArray("tx").floats(),
        root.getJSONArray("ty").floats(),
        root.getJSONArray("rotation").floats(),
        root.getJSONArray("scale").floats(),
      )
    }

    private fun JSONArray.floats() = FloatArray(length()) { getDouble(it).toFloat() }
  }
}

object StabilizationMatrix {
  fun compute(correction: FloatArray, zoom: Float, width: Float, height: Float, out: FloatArray) {
    val tx = correction[0]
    val ty = correction[1]
    val k = zoom * correction[3]
    val cosine = cos(correction[2])
    val sine = sin(correction[2])
    val ratio = height / width
    out[0] = cosine / k
    out[1] = sine / (ratio * k)
    out[2] = 0f
    out[3] = -sine * ratio / k
    out[4] = cosine / k
    out[5] = 0f
    out[6] = 0.5f - out[0] * (0.5f + tx) - out[3] * (0.5f - ty)
    out[7] = 0.5f - out[1] * (0.5f + tx) - out[4] * (0.5f - ty)
    out[8] = 1f
  }

  fun identity(out: FloatArray) {
    out.fill(0f)
    out[0] = 1f
    out[4] = 1f
    out[8] = 1f
  }
}

class StabilizationFiles(private val read: (String) -> Stabilization?) {
  private var held = emptyMap<String, Stabilization>()

  @Synchronized
  fun held(uris: Set<String>): Map<String, Stabilization>? {
    if (!held.keys.containsAll(uris)) return null
    held = held.filterKeys(uris::contains)
    return held
  }

  fun hold(uris: Set<String>): Map<String, Stabilization> = load(uris).also { synchronized(this) { held = it } }

  fun load(uris: Set<String>): Map<String, Stabilization> {
    val known = synchronized(this) { held }
    return uris.mapNotNull { uri -> (known[uri] ?: read(uri))?.let { uri to it } }.toMap()
  }
}

object Stabilizations {
  private const val TAG = "TrimoStabilize"

  private val files = StabilizationFiles { uri ->
    runCatching { Stabilization.parse(MediaSize.fileOf(uri).readText()) }
      .onFailure { Log.w(TAG, "Cannot read $uri", it) }
      .getOrNull()
  }

  private val loader = Executors.newSingleThreadExecutor { task ->
    Thread({
      Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
      task.run()
    }, "TrimoStabilize")
  }

  fun held(timeline: EngineTimeline) = files.held(urisOf(timeline))?.let { timeline.with(it) }

  fun holdThen(timeline: EngineTimeline, then: (EngineTimeline) -> Unit) =
    loader.execute { then(timeline.with(files.hold(urisOf(timeline)))) }

  fun load(timeline: EngineTimeline) = timeline.with(files.load(urisOf(timeline)))

  private fun urisOf(timeline: EngineTimeline) = timeline.segments.mapNotNull { it.stabilize?.uri }.toSet()

  private fun EngineTimeline.with(loaded: Map<String, Stabilization>) = copy(
    segments = segments.map { segment ->
      segment.stabilize?.let { segment.copy(stabilize = it.copy(file = loaded[it.uri])) } ?: segment
    },
  )
}
