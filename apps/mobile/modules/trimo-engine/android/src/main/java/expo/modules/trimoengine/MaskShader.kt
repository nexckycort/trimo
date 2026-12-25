package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.UnstableApi
import org.json.JSONArray
import org.json.JSONObject

enum class MaskShape(val code: Int) {
  CIRCLE(1),
  RECT(2),
  HEART(3),
  STAR(4),
  LINEAR(5),
  MIRROR(6),
}

data class MaskRow(val x: Float, val y: Float, val offset: Float)

data class EngineMask(
  val shape: MaskShape,
  val invert: Boolean,
  val toMaskX: MaskRow,
  val toMaskY: MaskRow,
  val inner: Float,
  val outer: Float,
  val extentX: Float,
  val extentY: Float,
) {
  companion object {
    fun parse(json: JSONObject?): EngineMask? {
      val name = json?.getString("shape") ?: return null
      val shape = MaskShape.entries.firstOrNull { it.name.equals(name, ignoreCase = true) } ?: return null
      return EngineMask(
        shape = shape,
        invert = json.getBoolean("invert"),
        toMaskX = row(json.getJSONArray("toMaskX")),
        toMaskY = row(json.getJSONArray("toMaskY")),
        inner = json.getDouble("inner").toFloat(),
        outer = json.getDouble("outer").toFloat(),
        extentX = json.getDouble("extentX").toFloat(),
        extentY = json.getDouble("extentY").toFloat(),
      )
    }

    private fun row(values: JSONArray) =
      MaskRow(values.getDouble(0).toFloat(), values.getDouble(1).toFloat(), values.getDouble(2).toFloat())
  }
}

@OptIn(UnstableApi::class)
object MaskShader {
  fun apply(program: GlProgram, mask: EngineMask) {
    program.setFloatsUniform("uMaskX", floatArrayOf(mask.toMaskX.x, mask.toMaskX.y, mask.toMaskX.offset, mask.inner))
    program.setFloatsUniform("uMaskY", floatArrayOf(mask.toMaskY.x, mask.toMaskY.y, mask.toMaskY.offset, mask.outer))
    program.setFloatsUniform(
      "uMaskShape",
      floatArrayOf(mask.shape.code.toFloat(), if (mask.invert) 1f else 0f, mask.extentX, mask.extentY),
    )
  }

  // The shapes mirror LookMasks.swift and the web engine's look shader so every platform cuts the same outline.
  const val GLSL = """
uniform vec4 uMaskX;
uniform vec4 uMaskY;
uniform vec4 uMaskShape;
float dot2(vec2 v) { return dot(v, v); }
float heart(vec2 q) {
  vec2 p = q * 1.25 + vec2(0.0, 0.6);
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return (sqrt(dot2(p - vec2(0.25, 0.75))) - 0.353553) / 1.25;
  return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y) / 1.25;
}
float star(vec2 q) {
  vec2 k1 = vec2(0.809017, -0.587785);
  vec2 k2 = vec2(-0.809017, -0.587785);
  vec2 p = vec2(abs(q.x), q.y);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= 0.5;
  vec2 ba = 0.45 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, 0.5);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float shapeDistance(vec2 q) {
  if (uMaskShape.x < 1.5) return length(q) - 0.5;
  if (uMaskShape.x < 2.5) {
    vec2 d = abs(q) - uMaskShape.zw;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }
  if (uMaskShape.x < 3.5) return heart(q);
  if (uMaskShape.x < 4.5) return star(q);
  if (uMaskShape.x < 5.5) return -q.y;
  return abs(q.y) - uMaskShape.w;
}
float maskCoverage(vec2 uv, float uvPerPixel) {
  vec2 q = vec2(dot(uMaskX.xyz, vec3(uv, 1.0)), dot(uMaskY.xyz, vec3(uv, 1.0)));
  float pixel = uvPerPixel * length(vec2(uMaskX.x, uMaskY.x));
  float inside = 1.0 - smoothstep(-max(uMaskX.w, pixel), max(uMaskY.w, pixel), shapeDistance(q));
  return uMaskShape.y > 0.5 ? 1.0 - inside : inside;
}
"""
}
