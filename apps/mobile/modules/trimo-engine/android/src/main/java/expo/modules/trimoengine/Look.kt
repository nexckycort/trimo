package expo.modules.trimoengine

import android.graphics.Color
import org.json.JSONObject

data class EngineAdjust(
  val brightness: Float,
  val contrast: Float,
  val saturation: Float,
  val temperature: Float,
  val tint: Float,
  val vignette: Float,
  val exposure: Float = 0f,
  val highlights: Float = 0f,
  val shadows: Float = 0f,
  val sharpen: Float = 0f,
  val fade: Float = 0f,
) {
  val isColorNeutral: Boolean
    get() = brightness == 0f && contrast == 0f && saturation == 0f && temperature == 0f && tint == 0f &&
      exposure == 0f && fade == 0f

  val isToned: Boolean
    get() = highlights != 0f || shadows != 0f

  // Column-major like RgbMatrix; mirrors TimelineAdjust.colorMatrix in Look.swift.
  fun colorMatrix(): FloatArray {
    val offset = brightness * 0.25f
    val gain = 1 + contrast * 0.5f
    val amount = 1 + saturation
    val exposed = Math.pow(2.0, exposure.toDouble()).toFloat()
    val faded = 1 - fade * 0.25f
    val luma = floatArrayOf(0.2126f, 0.7152f, 0.0722f)
    val channel = floatArrayOf(1 + temperature * 0.1f, 1 - tint * 0.1f, 1 - temperature * 0.1f)
    val matrix = FloatArray(16)
    for (column in 0..2) {
      for (row in 0..2) {
        val saturated = (1 - amount) * luma[column] + (if (row == column) amount else 0f)
        matrix[column * 4 + row] = faded * channel[row] * saturated * gain * exposed
      }
    }
    val shift = (offset - 0.5f) * gain + 0.5f
    for (row in 0..2) {
      matrix[12 + row] = faded * channel[row] * shift + fade * 0.2f
    }
    matrix[15] = 1f
    return matrix
  }

  companion object {
    val NEUTRAL = EngineAdjust(0f, 0f, 0f, 0f, 0f, 0f)

    fun parse(json: JSONObject?): EngineAdjust {
      if (json == null) return NEUTRAL
      return EngineAdjust(
        brightness = json.unit("brightness"),
        contrast = json.unit("contrast"),
        saturation = json.unit("saturation"),
        temperature = json.unit("temperature"),
        tint = json.unit("tint"),
        vignette = json.unit("vignette"),
        exposure = json.unit("exposure"),
        highlights = json.unit("highlights"),
        shadows = json.unit("shadows"),
        sharpen = json.unit("sharpen").coerceAtLeast(0f),
        fade = json.unit("fade").coerceAtLeast(0f),
      )
    }

    private fun JSONObject.unit(key: String) = optDouble(key, 0.0).toFloat().coerceIn(-1f, 1f)
  }
}

data class EngineLut(val uri: String, val intensity: Float)

data class EngineChroma(val color: Int, val similarity: Float, val smoothness: Float, val spill: Float)

enum class MaskShape(val code: Int) {
  CIRCLE(1),
  RECT(2),
  HEART(3),
  STAR(4),
}

data class EngineMask(val shape: MaskShape, val feather: Float, val invert: Boolean)

data class EngineCutout(
  val uri: String,
  val isImage: Boolean,
  val shiftUs: Long,
  val feather: Float,
  val realtime: Boolean = false,
)

data class EngineLook(
  val adjust: EngineAdjust,
  val lut: EngineLut?,
  val chroma: EngineChroma?,
  val mask: EngineMask?,
  val cutout: EngineCutout? = null,
) {
  val needsShader: Boolean
    get() = lut != null || chroma != null || mask != null || cutout != null || adjust.vignette != 0f ||
      adjust.isToned || adjust.sharpen != 0f

  companion object {
    fun parse(json: JSONObject) = EngineLook(
      adjust = EngineAdjust.parse(json.optJSONObject("adjust")),
      lut = json.optJSONObject("lut")?.let {
        EngineLut(it.getString("uri"), it.getDouble("intensity").toFloat().coerceIn(0f, 1f))
      },
      chroma = json.optJSONObject("chroma")?.let {
        EngineChroma(
          color = Color.parseColor(it.getString("color")),
          similarity = it.getDouble("similarity").toFloat(),
          smoothness = it.getDouble("smoothness").toFloat(),
          spill = it.getDouble("spill").toFloat(),
        )
      },
      mask = json.optJSONObject("mask")?.let { mask ->
        MaskShape.entries.firstOrNull { it.name.equals(mask.getString("shape"), ignoreCase = true) }?.let {
          EngineMask(it, mask.getDouble("feather").toFloat(), mask.getBoolean("invert"))
        }
      },
      cutout = json.optJSONObject("cutout")?.let {
        EngineCutout(
          uri = it.getString("uri"),
          isImage = it.getString("kind") == "image",
          shiftUs = it.getDouble("offsetUs").toLong() - json.getDouble("startUs").toLong(),
          feather = it.getDouble("feather").toFloat().coerceIn(0f, 1f),
        )
      },
    )
  }
}
