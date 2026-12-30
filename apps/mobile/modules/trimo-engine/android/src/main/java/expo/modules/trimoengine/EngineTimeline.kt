package expo.modules.trimoengine

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToLong

data class VoiceProfile(
  val highpass: Double,
  val lowpass: Double,
  val peak: Double,
  val gainDb: Double,
  val drive: Double,
) {
  companion object {
    fun parse(json: JSONObject) = VoiceProfile(
      json.getDouble("highpass"), json.getDouble("lowpass"), json.getDouble("peak"),
      json.getDouble("gainDb"), json.getDouble("drive"),
    )
  }
}

data class EngineCanvas(val width: Int, val height: Int, val fps: Int)

data class EngineSegment(
  val clipId: String,
  val uri: String,
  val isImage: Boolean,
  val startUs: Long,
  val inUs: Long,
  val outUs: Long,
  val sourceDurationUs: Long,
  val volume: Float,
  val filter: EngineFilter?,
  val fadeInUs: Long,
  val fadeOutUs: Long,
  val speed: Float,
  val look: EngineLook,
  val framing: SegmentFraming = SegmentFraming.FIT,
  val transition: EngineTransition? = null,
  val effect: EngineEffect? = null,
  val stabilize: EngineStabilize? = null,
  val noiseReduction: Float = 0f,
  val enhanceVoice: Boolean = false,
  val voiceProfile: VoiceProfile? = null,
  val mask: EngineMask? = null,
) {
  val durationUs: Long get() = ((outUs - inUs) / speed.toDouble()).roundToLong()
}

data class EngineFilter(val kind: String, val intensity: Float)

data class EngineStabilize(val uri: String, val file: Stabilization? = null)

data class EngineFilterSegment(val startUs: Long, val endUs: Long, val kind: String, val intensity: Float)

data class EngineTextBox(val color: Int, val radius: Float, val lines: Boolean, val tail: Boolean = false) {
  companion object {
    val CLASSIC = EngineTextBox(Color.argb(140, 0, 0, 0), 0.25f, false)

    fun parse(b: JSONObject) = EngineTextBox(
      color = Color.parseColor(b.getString("color")),
      radius = b.getDouble("radius").toFloat(),
      lines = b.getBoolean("lines"),
      tail = b.optBoolean("tail"),
    )
  }
}

data class EngineText(
  val id: String,
  val text: String,
  val startUs: Long,
  val endUs: Long,
  val x: Float,
  val y: Float,
  val size: Float,
  val color: Int,
  val box: EngineTextBox?,
  val keyframes: Keyframes,
  val font: String,
  val align: String,
  val stroke: EngineStroke?,
  val shadow: Boolean,
  val animIn: EngineTextAnimation,
  val animOut: EngineTextAnimation,
  val rotation: Float,
  val spans: List<EngineSpan>,
  val animLoop: EngineTextLoop = EngineTextLoop.NONE,
) {
  val maxSize: Float = if (keyframes.isEmpty) size else keyframes.max(2)

  companion object {
    fun parse(t: JSONObject) = EngineText(
      id = t.getString("id"),
      text = t.getString("text"),
      startUs = t.getDouble("startUs").toLong(),
      endUs = t.getDouble("endUs").toLong(),
      x = t.getDouble("x").toFloat(),
      y = t.getDouble("y").toFloat(),
      size = t.getDouble("size").toFloat(),
      color = Color.parseColor(t.getString("color")),
      box = if (t.getBoolean("background")) t.optJSONObject("box")?.let(EngineTextBox::parse) ?: EngineTextBox.CLASSIC else null,
      keyframes = Keyframes.parse(t.getJSONArray("keyframes")) { k ->
        floatArrayOf(k.getDouble("x").toFloat(), k.getDouble("y").toFloat(), k.getDouble("size").toFloat())
      },
      font = t.getString("font"),
      align = t.getString("align"),
      stroke = t.optJSONObject("stroke")?.let {
        EngineStroke(Color.parseColor(it.getString("color")), it.getDouble("width").toFloat())
      },
      shadow = t.getBoolean("shadow"),
      animIn = EngineTextAnimation.parse(t.getJSONObject("animIn")),
      animOut = EngineTextAnimation.parse(t.getJSONObject("animOut")),
      rotation = t.optDouble("rotation", 0.0).toFloat(),
      spans = t.getJSONArray("spans").let { spans -> (0 until spans.length()).map { EngineSpan.parse(spans.getJSONObject(it)) } },
      animLoop = EngineTextLoop.parse(t.getJSONObject("animLoop")),
    )
  }
}

data class EngineDuck(
  val amountDb: Double,
  val attackUs: Long,
  val releaseUs: Long,
  val starts: List<Long>,
  val ends: List<Long>,
)

data class EngineAudio(
  val id: String,
  val uri: String,
  val startUs: Long,
  val inUs: Long,
  val outUs: Long,
  val sourceDurationUs: Long,
  val volume: Float,
  val fadeInUs: Long,
  val fadeOutUs: Long,
  val speed: Float = 1f,
  val noiseReduction: Float = 0f,
  val enhanceVoice: Boolean = false,
  val voiceProfile: VoiceProfile? = null,
  val duck: EngineDuck? = null,
) {
  val durationUs: Long get() = (outUs - inUs) * 100 / (speed * 100).roundToLong()
}

data class EngineTransform(
  val x: Float,
  val y: Float,
  val scale: Float,
  val rotation: Float,
  val opacity: Float,
) {
  fun values() = floatArrayOf(x, y, scale, rotation, opacity)

  companion object {
    fun of(values: FloatArray) = EngineTransform(values[0], values[1], values[2], values[3], values[4])
  }
}

data class EngineRun(val uris: List<String>, val everyUs: Long)

data class EngineOverlay(
  val id: String,
  val uri: String,
  val isImage: Boolean,
  val startUs: Long,
  val inUs: Long,
  val outUs: Long,
  val sourceDurationUs: Long,
  val width: Int,
  val height: Int,
  val transform: EngineTransform,
  val keyframes: Keyframes,
  val volume: Float,
  val look: EngineLook,
  val run: EngineRun? = null,
) {
  val durationUs: Long get() = outUs - inUs
  val pictures: List<String> get() = run?.uris ?: listOf(uri)
  val endUs: Long get() = startUs + durationUs
  val maxScale: Float = if (keyframes.isEmpty) transform.scale else keyframes.max(2)
  val bakedScale: Float get() = maxScale.coerceAtMost(1f)
}

class UnsupportedTimelineException(version: Int) :
  IllegalArgumentException("Timeline schema $version is not supported by this app (expected ${EngineTimeline.SCHEMA_VERSION})")

data class EngineTimeline(
  val durationUs: Long,
  val canvas: EngineCanvas,
  val segments: List<EngineSegment>,
  val texts: List<EngineText>,
  val audio: List<EngineAudio>,
  val overlays: List<EngineOverlay>,
  val background: EngineBackground = EngineBackground.BLACK,
  val filters: List<EngineFilterSegment> = emptyList(),
  val hiddenTextIds: Set<String> = emptySet(),
) {
  fun withRealtimeMattes() = copy(
    overlays = overlays.map { overlay ->
      overlay.look.cutout?.let { overlay.copy(look = overlay.look.copy(cutout = it.copy(realtime = true))) } ?: overlay
    },
  )

  companion object {
    const val SCHEMA_VERSION = 17

    fun parse(json: String, visualExport: Boolean = false): EngineTimeline {
      val root = JSONObject(json)
      val schemaVersion = root.optInt("schemaVersion", 0)
      if (schemaVersion != SCHEMA_VERSION) throw UnsupportedTimelineException(schemaVersion)
      val canvasJson = root.getJSONObject("canvas")
      val canvas = EngineCanvas(
        width = canvasJson.getInt("width"),
        height = canvasJson.getInt("height"),
        fps = canvasJson.getInt("fps").coerceAtLeast(1),
      )
      val segments = root.getJSONArray("segments").objects().map { s ->
        val kind = s.getString("kind")
        require(kind == "image" || kind == "video")
        EngineSegment(
          clipId = s.getString("clipId"),
          uri = s.getString("uri"),
          isImage = kind == "image",
          startUs = s.getDouble("startUs").toLong(),
          inUs = s.getDouble("inUs").toLong(),
          outUs = s.getDouble("outUs").toLong(),
          sourceDurationUs = s.getDouble("sourceDurationUs").toLong(),
          volume = s.getDouble("volume").toFloat(),
          filter = s.optJSONObject("filter")?.let {
            EngineFilter(it.getString("kind"), it.getDouble("intensity").toFloat().coerceIn(0f, 1f))
          },
          fadeInUs = s.getDouble("fadeInUs").toLong(),
          fadeOutUs = s.getDouble("fadeOutUs").toLong(),
          speed = s.getDouble("speed").toFloat().coerceIn(0.1f, 10f),
          look = EngineLook.parse(s).copy(mask = null),
          framing = SegmentFraming.parse(s),
          transition = EngineTransition.parse(s.optJSONObject("transition")),
          effect = s.optJSONObject("effect")?.let {
            EngineEffect(it.getString("kind"), it.getDouble("intensity").toFloat().coerceIn(0f, 1f))
          },
          stabilize = s.optJSONObject("stabilize")?.let { EngineStabilize(it.getString("uri")) },
          noiseReduction = s.getDouble("noiseReduction").toFloat().coerceIn(0f, 1f),
          enhanceVoice = s.getBoolean("enhanceVoice"),
          voiceProfile = s.optJSONObject("voiceProfile")?.let(VoiceProfile::parse),
          mask = EngineMask.parse(s.optJSONObject("mask")),
        )
      }.onEach {
        require(it.startUs >= 0 && it.inUs >= 0 && it.durationUs > 0)
        require(it.isImage || it.outUs <= it.sourceDurationUs)
      }
      TextFonts.register(root.optJSONObject("fonts"), visualExport)
      if (visualExport) segments.mapNotNull { it.look.lut?.uri }.distinct().forEach(CubeLuts::prepareExport)
      val texts = root.getJSONArray("texts").objects().map(EngineText::parse)
      val audio = root.getJSONArray("audio").objects().map { a ->
        EngineAudio(
          id = a.getString("id"),
          uri = a.getString("uri"),
          startUs = a.getDouble("startUs").toLong(),
          inUs = a.getDouble("inUs").toLong(),
          outUs = a.getDouble("outUs").toLong(),
          sourceDurationUs = a.getDouble("sourceDurationUs").toLong(),
          volume = a.getDouble("volume").toFloat(),
          fadeInUs = a.getDouble("fadeInUs").toLong(),
          fadeOutUs = a.getDouble("fadeOutUs").toLong(),
          speed = a.getDouble("speed").toFloat().coerceIn(0.1f, 10f),
          noiseReduction = a.getDouble("noiseReduction").toFloat().coerceIn(0f, 1f),
          enhanceVoice = a.getBoolean("enhanceVoice"),
          voiceProfile = a.optJSONObject("voiceProfile")?.let(VoiceProfile::parse),
          duck = a.optJSONObject("duck")?.let { d ->
            val ranges = d.getJSONArray("ranges").objects()
            EngineDuck(
              amountDb = d.getDouble("amountDb"),
              attackUs = d.getDouble("attackUs").toLong(),
              releaseUs = d.getDouble("releaseUs").toLong(),
              starts = ranges.map { it.getDouble("startUs").toLong() },
              ends = ranges.map { it.getDouble("endUs").toLong() },
            )
          },
        )
      }.filter { it.durationUs > 0 }
      val overlays = root.getJSONArray("overlays").objects().map { o ->
        EngineOverlay(
          id = o.getString("id"),
          uri = o.getString("uri"),
          isImage = o.getString("kind") == "image",
          startUs = o.getDouble("startUs").toLong(),
          inUs = o.getDouble("inUs").toLong(),
          outUs = o.getDouble("outUs").toLong(),
          sourceDurationUs = o.getDouble("sourceDurationUs").toLong(),
          width = o.getInt("width"),
          height = o.getInt("height"),
          transform = EngineTransform.of(o.getJSONObject("transform").transformValues()),
          keyframes = Keyframes.parse(o.getJSONArray("keyframes")) { it.getJSONObject("transform").transformValues() },
          volume = o.getDouble("volume").toFloat(),
          look = EngineLook.parse(o),
          run = o.optJSONObject("run")?.let { run ->
            val uris = run.getJSONArray("uris")
            EngineRun(List(uris.length()) { uris.getString(it) }, run.getDouble("everyUs").toLong().coerceAtLeast(1))
          },
        )
      }.filter { it.durationUs > 0 }
      val filters = root.getJSONArray("filters").objects().map { f ->
        EngineFilterSegment(
          startUs = f.getDouble("startUs").toLong(),
          endUs = f.getDouble("endUs").toLong(),
          kind = f.getString("kind"),
          intensity = f.getDouble("intensity").toFloat().coerceIn(0f, 1f),
        )
      }.filter { it.endUs > it.startUs && it.intensity > 0f }
      return EngineTimeline(
        root.getDouble("durationUs").toLong(),
        canvas,
        segments,
        texts,
        audio,
        overlays,
        EngineBackground.parse(root.getJSONObject("background")),
        filters,
        root.optJSONArray("hiddenTextIds")?.let { ids -> (0 until ids.length()).mapTo(HashSet()) { ids.getString(it) } } ?: emptySet(),
      )
    }

    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
  }
}

internal fun JSONObject.transformValues() = floatArrayOf(
  getDouble("x").toFloat(),
  getDouble("y").toFloat(),
  getDouble("scale").toFloat(),
  getDouble("rotation").toFloat(),
  getDouble("opacity").toFloat(),
)
