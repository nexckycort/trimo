package expo.modules.trimoengine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import androidx.media3.effect.RgbMatrix

@OptIn(UnstableApi::class)
object LookEffects {
  // Colour-only looks stay an RgbMatrix so Media3 folds them into the pass that already draws the frame.
  fun forItem(look: () -> EngineLook): List<Effect> = when {
    look().needsShader -> listOf(LookEffect(look))
    look().adjust.isColorNeutral -> emptyList()
    else -> listOf(LookMatrix(look))
  }
}

@OptIn(UnstableApi::class)
private class LookMatrix(private val look: () -> EngineLook) : RgbMatrix {
  private val matrix = Cached<EngineLook, FloatArray> { it.adjust.colorMatrix() }

  override fun getMatrix(presentationTimeUs: Long, useHdr: Boolean): FloatArray = matrix.of(look())
}

@OptIn(UnstableApi::class)
private class LookEffect(private val current: () -> EngineLook) : GlEffect {
  private val look = current()
  private val lut = look.lut?.let { CubeLuts.bitmap(it.uri) }

  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    LookShaderProgram(look, current, lut, useHdr)
}

@OptIn(UnstableApi::class)
private inline fun <T> gl(block: () -> T): T =
  try {
    block()
  } catch (error: GlUtil.GlException) {
    throw VideoFrameProcessingException(error)
  }

@OptIn(UnstableApi::class)
private class LookShaderProgram(
  private val look: EngineLook,
  private val current: () -> EngineLook,
  private val lut: Bitmap?,
  useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, 1) {
  private var applied: EngineLook? = null
  private val lutTexture = look.lut?.let { source -> lut?.let { gl { GlPrograms.lutTexture(source.uri, it) } } } ?: 0
  private val matte = look.cutout?.let { gl { MatteLayer.open(it) } }
  private val program = releasingOnFailure({ matte?.release() }) {
    gl { GlPrograms.acquire(VERTEX, defines(useHdr) + FRAGMENT) }
  }

  init {
    if (lut != null) program.setFloatUniform("uLutSize", lut.width.toFloat())
    look.cutout?.takeIf { matte != null }?.let { cutout ->
      val ramp = 0.05f + cutout.feather * 0.35f
      val range = if (cutout.isImage) floatArrayOf(0f, 1f) else floatArrayOf(16f / 255f, 255f / 219f)
      program.setFloatsUniform("uCutout", floatArrayOf(range[0], range[1], 0.5f - ramp, 0.5f / ramp))
    }
  }

  private fun apply(next: EngineLook) {
    applied = next
    program.setFloatsUniform("uColorMatrix", next.adjust.colorMatrix())
    if (lut != null) program.setFloatUniform("uLutIntensity", next.lut?.intensity ?: 1f)
    if (look.adjust.vignette != 0f) program.setFloatUniform("uVignette", next.adjust.vignette)
    if (look.adjust.isToned) program.setFloatsUniform("uTone", floatArrayOf(next.adjust.shadows, next.adjust.highlights))
    if (look.adjust.sharpen != 0f) program.setFloatUniform("uSharpen", next.adjust.sharpen)
    next.chroma?.let { chroma ->
      val red = Color.red(chroma.color) / 255f
      val green = Color.green(chroma.color) / 255f
      val blue = Color.blue(chroma.color) / 255f
      program.setFloatsUniform(
        "uChroma",
        floatArrayOf(
          -0.100644f * red - 0.338572f * green + 0.439216f * blue + 0.5f,
          0.439216f * red - 0.398942f * green - 0.040274f * blue + 0.5f,
          chroma.similarity,
          chroma.smoothness,
        ),
      )
      program.setFloatUniform("uSpill", chroma.spill)
    }
    next.mask?.let { mask ->
      program.setFloatsUniform(
        "uMask",
        floatArrayOf(mask.shape.code.toFloat(), mask.feather, if (mask.invert) 1f else 0f),
      )
    }
  }

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    if (look.adjust.vignette != 0f || look.mask != null) {
      program.setFloatsUniform("uSize", floatArrayOf(inputWidth.toFloat(), inputHeight.toFloat()))
    }
    if (look.adjust.sharpen != 0f) {
      val reach = maxOf(1f, minOf(inputWidth, inputHeight) / 720f)
      program.setFloatsUniform("uSharpenStep", floatArrayOf(reach / inputWidth, reach / inputHeight))
    }
    return Size(inputWidth, inputHeight)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    gl {
      val next = current()
      if (next !== applied) apply(next)
      program.use()
      program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
      if (lutTexture != 0) program.setSamplerTexIdUniform("uLut", lutTexture, 1)
      matte?.let { layer ->
        if (layer.update(presentationTimeUs)) {
          program.setFloatsUniform("uMatteStep", layer.step)
        }
        program.setSamplerTexIdUniform("uMatte", layer.texture, 2)
      }
      program.bindAttributesAndUniforms()
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }
  }

  override fun release() {
    super.release()
    gl {
      GlPrograms.recycle(program)
      matte?.release()
    }
  }

  private inline fun <T> releasingOnFailure(release: () -> Unit, create: () -> T): T =
    try {
      create()
    } catch (error: Exception) {
      runCatching(release)
      throw error
    }

  private fun defines(useHdr: Boolean) = buildString {
    append("#version 100\n")
    if (useHdr) append("#define HDR\n")
    if (lut != null) append("#define LUT\n")
    if (look.chroma != null) append("#define CHROMA\n")
    if (look.adjust.vignette != 0f) append("#define VIGNETTE\n")
    if (look.adjust.isToned) append("#define TONE\n")
    if (look.adjust.sharpen != 0f) append("#define SHARPEN\n")
    if (look.mask != null) append("#define MASK\n")
    if (matte != null) append("#define CUTOUT\n")
  }

  private companion object {
    const val VERTEX = """#version 100
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

    // The shapes mirror LookMasks.swift so both platforms cut the same outline.
    const val FRAGMENT = """
precision highp float;
uniform sampler2D uTexSampler;
uniform mat4 uColorMatrix;
varying vec2 vTexSamplingCoord;
#ifdef LUT
uniform sampler2D uLut;
uniform float uLutSize;
uniform float uLutIntensity;
vec3 lookup(vec3 color) {
  float red = color.r * (uLutSize - 1.0);
  float redLow = clamp(floor(red), 0.0, uLutSize - 2.0);
  float lowerY = (0.5 + redLow * uLutSize + color.g * (uLutSize - 1.0)) / (uLutSize * uLutSize);
  float upperY = lowerY + 1.0 / uLutSize;
  float x = (0.5 + color.b * (uLutSize - 1.0)) / uLutSize;
  vec3 lower = texture2D(uLut, vec2(x, lowerY)).rgb;
  vec3 upper = texture2D(uLut, vec2(x, upperY)).rgb;
  return mix(lower, upper, red - redLow);
}
#endif
#ifdef CHROMA
uniform vec4 uChroma;
uniform float uSpill;
#endif
#if defined(VIGNETTE) || defined(MASK)
uniform vec2 uSize;
#endif
#ifdef VIGNETTE
uniform float uVignette;
#endif
#ifdef TONE
uniform vec2 uTone;
#endif
#ifdef SHARPEN
uniform float uSharpen;
uniform vec2 uSharpenStep;
#endif
#ifdef CUTOUT
uniform sampler2D uMatte;
uniform vec2 uMatteStep;
uniform vec4 uCutout;
float matteAt(vec2 coord) {
  return clamp((texture2D(uMatte, coord).r - uCutout.x) * uCutout.y, 0.0, 1.0);
}
#endif
#ifdef MASK
uniform vec3 uMask;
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
float shapeDistance(vec2 q, vec2 halfExtent) {
  if (uMask.x < 1.5) return length(q) - 0.5;
  if (uMask.x < 2.5) {
    vec2 d = abs(q) - halfExtent * 0.8;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }
  if (uMask.x < 3.5) return heart(q);
  return star(q);
}
#endif
void main() {
  vec4 color = texture2D(uTexSampler, vTexSamplingCoord);
#ifdef SHARPEN
  vec3 around = (texture2D(uTexSampler, vTexSamplingCoord + vec2(uSharpenStep.x, 0.0)).rgb +
    texture2D(uTexSampler, vTexSamplingCoord - vec2(uSharpenStep.x, 0.0)).rgb +
    texture2D(uTexSampler, vTexSamplingCoord + vec2(0.0, uSharpenStep.y)).rgb +
    texture2D(uTexSampler, vTexSamplingCoord - vec2(0.0, uSharpenStep.y)).rgb) * 0.25;
  color.rgb = clamp(color.rgb + (color.rgb - around) * uSharpen * 1.5, 0.0, 1.0);
#endif
  vec3 rgb = color.rgb;
  float alpha = color.a;
#ifdef HDR
  rgb = pow(clamp(rgb, 0.0, 1.0), vec3(1.0 / 2.2));
#endif
#ifdef CHROMA
  vec2 cbcr = vec2(
    dot(rgb, vec3(-0.100644, -0.338572, 0.439216)) + 0.5,
    dot(rgb, vec3(0.439216, -0.398942, -0.040274)) + 0.5);
  float base = distance(uChroma.xy, cbcr) - uChroma.z;
  alpha *= pow(clamp(base / max(uChroma.w, 0.0001), 0.0, 1.0), 1.5);
  float spill = pow(clamp(base / max(uSpill, 0.0001), 0.0, 1.0), 1.5);
  rgb = mix(vec3(dot(rgb, vec3(0.2126, 0.7152, 0.0722))), rgb, spill);
#endif
  rgb = clamp((uColorMatrix * vec4(rgb, 1.0)).rgb, 0.0, 1.0);
#ifdef TONE
  float toneLuma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  float lift = uTone.x * (1.0 - smoothstep(0.0, 0.55, toneLuma)) + uTone.y * smoothstep(0.45, 1.0, toneLuma);
  rgb = clamp(rgb + lift * 0.25, 0.0, 1.0);
#endif
#ifdef LUT
  rgb = mix(rgb, lookup(rgb), uLutIntensity);
#endif
#ifdef VIGNETTE
  vec2 fromCenter = (vTexSamplingCoord - 0.5) * uSize;
  float ramp = clamp((length(fromCenter) / (0.5 * length(uSize)) - 0.4) / 0.6, 0.0, 1.0);
  rgb = uVignette > 0.0 ? rgb * (1.0 - uVignette * ramp) : rgb + (1.0 - rgb) * (-uVignette * ramp);
#endif
#ifdef CUTOUT
  vec2 matteCoord = vec2(vTexSamplingCoord.x, 1.0 - vTexSamplingCoord.y);
  float matte = 0.0;
  for (int dx = -1; dx <= 1; dx++) {
    for (int dy = -1; dy <= 1; dy++) {
      matte += matteAt(matteCoord + vec2(float(dx), float(dy)) * uMatteStep);
    }
  }
  alpha *= clamp((matte / 9.0 - uCutout.z) * uCutout.w, 0.0, 1.0);
#endif
#ifdef MASK
  float side = min(uSize.x, uSize.y);
  vec2 q = (vTexSamplingCoord - 0.5) * uSize / side;
  float edge = max(uMask.y * 0.25, 1.0 / side);
  float inside = 1.0 - smoothstep(-edge, edge, shapeDistance(q, 0.5 * uSize / side));
  alpha *= uMask.z > 0.5 ? 1.0 - inside : inside;
#endif
#ifdef HDR
  rgb = pow(rgb, vec3(2.2));
#endif
  gl_FragColor = vec4(rgb, alpha);
}
"""
  }
}
