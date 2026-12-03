package expo.modules.trimoengine

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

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
  val filter: String?,
) {
  val durationUs: Long get() = outUs - inUs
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
  val background: Boolean,
)

data class EngineAudio(
  val id: String,
  val uri: String,
  val startUs: Long,
  val inUs: Long,
  val outUs: Long,
  val sourceDurationUs: Long,
  val volume: Float,
) {
  val durationUs: Long get() = outUs - inUs
}

data class EngineTimeline(
  val durationUs: Long,
  val canvas: EngineCanvas,
  val segments: List<EngineSegment>,
  val texts: List<EngineText>,
  val audio: List<EngineAudio>,
) {
  companion object {
    fun parse(json: String): EngineTimeline {
      val root = JSONObject(json)
      val canvasJson = root.getJSONObject("canvas")
      val canvas = EngineCanvas(
        width = canvasJson.getInt("width"),
        height = canvasJson.getInt("height"),
        fps = canvasJson.optInt("fps", 30).coerceAtLeast(1),
      )
      val segments = root.getJSONArray("segments").objects().map { s ->
        EngineSegment(
          clipId = s.getString("clipId"),
          uri = s.getString("uri"),
          isImage = s.getString("kind") == "image",
          startUs = s.getDouble("startUs").toLong(),
          inUs = s.getDouble("inUs").toLong(),
          outUs = s.getDouble("outUs").toLong(),
          sourceDurationUs = s.optDouble("sourceDurationUs", s.getDouble("outUs")).toLong(),
          volume = s.getDouble("volume").toFloat(),
          filter = if (s.isNull("filter")) null else s.getString("filter"),
        )
      }.filter { it.durationUs > 0 }
      val texts = root.getJSONArray("texts").objects().map { t ->
        EngineText(
          id = t.getString("id"),
          text = t.getString("text"),
          startUs = t.getDouble("startUs").toLong(),
          endUs = t.getDouble("endUs").toLong(),
          x = t.getDouble("x").toFloat(),
          y = t.getDouble("y").toFloat(),
          size = t.getDouble("size").toFloat(),
          color = Color.parseColor(t.getString("color")),
          background = t.getBoolean("background"),
        )
      }
      val audio = root.getJSONArray("audio").objects().map { a ->
        EngineAudio(
          id = a.getString("id"),
          uri = a.getString("uri"),
          startUs = a.getDouble("startUs").toLong(),
          inUs = a.getDouble("inUs").toLong(),
          outUs = a.getDouble("outUs").toLong(),
          sourceDurationUs = a.getDouble("sourceDurationUs").toLong(),
          volume = a.getDouble("volume").toFloat(),
        )
      }.filter { it.durationUs > 0 }
      return EngineTimeline(
        root.optDouble("durationUs", 0.0).toLong(),
        canvas,
        segments,
        texts,
        audio,
      )
    }

    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
  }
}
