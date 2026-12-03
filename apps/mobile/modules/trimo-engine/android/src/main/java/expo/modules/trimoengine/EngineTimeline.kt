package expo.modules.trimoengine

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
) {
  val durationUs: Long get() = outUs - inUs
}

data class EngineTimeline(
  val durationUs: Long,
  val canvas: EngineCanvas,
  val segments: List<EngineSegment>,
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
      val segmentsJson = root.getJSONArray("segments")
      val segments = (0 until segmentsJson.length()).map { i ->
        val s = segmentsJson.getJSONObject(i)
        EngineSegment(
          clipId = s.getString("clipId"),
          uri = s.getString("uri"),
          isImage = s.getString("kind") == "image",
          startUs = s.getDouble("startUs").toLong(),
          inUs = s.getDouble("inUs").toLong(),
          outUs = s.getDouble("outUs").toLong(),
          sourceDurationUs = s.optDouble("sourceDurationUs", s.getDouble("outUs")).toLong(),
        )
      }.filter { it.durationUs > 0 }
      return EngineTimeline(root.optDouble("durationUs", 0.0).toLong(), canvas, segments)
    }
  }
}
