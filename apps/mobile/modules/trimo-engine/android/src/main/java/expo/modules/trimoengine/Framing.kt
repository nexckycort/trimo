package expo.modules.trimoengine

import android.content.Context
import android.graphics.Color
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import org.json.JSONObject
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

class SegmentFraming(
  val transform: EngineTransform,
  val keyframes: Keyframes,
  val crop: FloatArray,
  val flipX: Boolean,
  val flipY: Boolean,
) {
  fun cropped(crop: FloatArray) = SegmentFraming(transform, keyframes, crop, flipX, flipY)

  override fun equals(other: Any?) =
    other is SegmentFraming &&
      transform == other.transform &&
      keyframes == other.keyframes &&
      crop.contentEquals(other.crop) &&
      flipX == other.flipX &&
      flipY == other.flipY

  override fun hashCode() = 31 * transform.hashCode() + crop.contentHashCode()

  companion object {
    val FIT = SegmentFraming(
      EngineTransform(0.5f, 0.5f, 1f, 0f, 1f),
      Keyframes(LongArray(0), FloatArray(0), emptyArray(), 5),
      FloatArray(4),
      flipX = false,
      flipY = false,
    )

    fun parse(segment: JSONObject): SegmentFraming {
      val crop = segment.optJSONObject("crop")
      return SegmentFraming(
        transform = segment.optJSONObject("transform")?.let { EngineTransform.of(it.transform()) } ?: FIT.transform,
        keyframes = segment.optJSONArray("keyframes")
          ?.let { array -> Keyframes.parse(array) { it.getJSONObject("transform").transform() } }
          ?: FIT.keyframes,
        crop = floatArrayOf(
          crop?.optDouble("left", 0.0)?.toFloat() ?: 0f,
          crop?.optDouble("top", 0.0)?.toFloat() ?: 0f,
          crop?.optDouble("right", 0.0)?.toFloat() ?: 0f,
          crop?.optDouble("bottom", 0.0)?.toFloat() ?: 0f,
        ),
        flipX = segment.optBoolean("flipX", false),
        flipY = segment.optBoolean("flipY", false),
      )
    }

    private fun JSONObject.transform() = floatArrayOf(
      getDouble("x").toFloat(),
      getDouble("y").toFloat(),
      getDouble("scale").toFloat(),
      getDouble("rotation").toFloat(),
      getDouble("opacity").toFloat(),
    )
  }
}

data class EngineBackground(val color: Int, val blurAmount: Float?) {
  companion object {
    val BLACK = EngineBackground(Color.BLACK, null)

    fun parse(json: JSONObject?): EngineBackground = when (json?.optString("kind")) {
      "blur" -> EngineBackground(Color.BLACK, json.optDouble("amount", 0.5).toFloat().coerceIn(0f, 1f))
      "color" -> EngineBackground(Color.parseColor(json.getString("color")), null)
      else -> BLACK
    }
  }
}

@OptIn(UnstableApi::class)
class FramingEffect(
  private val segment: () -> EngineSegment,
  private val background: () -> EngineBackground,
  private val outputWidth: Int,
  private val outputHeight: Int,
) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    FramingShaderProgram(segment, background, Size(outputWidth, outputHeight), useHdr)
}

@OptIn(UnstableApi::class)
private class FramingShaderProgram(
  private val segment: () -> EngineSegment,
  private val background: () -> EngineBackground,
  private val output: Size,
  useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, 1) {
  private val startUs = segment().startUs
  private val masked = segment().mask != null
  private val composite = program(if (masked) MASKED_COMPOSITE_SHADER else COMPOSITE_SHADER)
  private val blur = background().blurAmount?.let { BackgroundBlur(it, useHdr) }
  private var framed: EngineSegment? = null
  private var framing = SegmentFraming.FIT
  private var filled: EngineBackground? = null
  private val values = FloatArray(5)
  private val toSource = FloatArray(9)
  private val cropRect = FloatArray(4)
  private val edge = FloatArray(2)
  private val fill = FloatArray(4)
  private val backgroundColor = FloatArray(4)
  private val correction = FloatArray(4)
  private val stabilize = FloatArray(9).also(StabilizationMatrix::identity)
  private var inputWidth = 1
  private var inputHeight = 1

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    this.inputWidth = inputWidth
    this.inputHeight = inputHeight
    val inputAspect = inputWidth.toFloat() / inputHeight
    val outputAspect = output.width.toFloat() / output.height
    val scaleX = if (inputAspect > outputAspect) outputAspect / inputAspect else 1f
    val scaleY = if (inputAspect > outputAspect) 1f else inputAspect / outputAspect
    fill[0] = scaleX
    fill[1] = scaleY
    fill[2] = 0.5f - 0.5f * scaleX
    fill[3] = 0.5f - 0.5f * scaleY
    blur?.configure(inputWidth, inputHeight)
    return output
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    val nextSegment = segment()
    if (nextSegment !== framed) {
      framed = nextSegment
      framing = nextSegment.framing
      framing.transform.values().copyInto(values)
      cropRect[0] = framing.crop[0]
      cropRect[1] = framing.crop[3]
      cropRect[2] = 1 - framing.crop[2]
      cropRect[3] = 1 - framing.crop[1]
      StabilizationMatrix.identity(stabilize)
      nextSegment.mask?.let { MaskShader.apply(composite, it) }
    }
    nextSegment.stabilize?.file?.let { stabilizeAt(it, nextSegment, presentationTimeUs) }
    val nextBackground = background()
    if (nextBackground !== filled) {
      filled = nextBackground
      backgroundColor[0] = Color.red(nextBackground.color) / 255f
      backgroundColor[1] = Color.green(nextBackground.color) / 255f
      backgroundColor[2] = Color.blue(nextBackground.color) / 255f
    }
    if (!framing.keyframes.isEmpty) framing.keyframes.evaluate(presentationTimeUs - startUs, values)
    val fillsCanvas = FramingMatrix.compute(
      output.width.toFloat(),
      output.height.toFloat(),
      inputWidth.toFloat(),
      inputHeight.toFloat(),
      framing,
      values,
      toSource,
      edge,
    )
    val coversCanvas = fillsCanvas && !masked
    val blurredTexId = if (blur != null && !coversCanvas) blur.render(inputTexId) else inputTexId
    backgroundColor[3] = if (blur != null && !coversCanvas) 1f else 0f
    composite.use()
    composite.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
    composite.setSamplerTexIdUniform("uBlur", blurredTexId, 1)
    composite.setFloatsUniform("uToSource", toSource)
    composite.setFloatsUniform("uStabilize", stabilize)
    composite.setFloatsUniform("uCropRect", cropRect)
    composite.setFloatsUniform("uEdge", edge)
    composite.setFloatsUniform("uFill", fill)
    composite.setFloatsUniform("uBackground", backgroundColor)
    composite.setFloatUniform("uOpacity", values[4].coerceIn(0f, 1f))
    composite.bindAttributesAndUniforms()
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    GlUtil.checkGlError()
  }

  private fun stabilizeAt(file: Stabilization, segment: EngineSegment, presentationTimeUs: Long) {
    file.sample(segment.inUs + ((presentationTimeUs - startUs) * segment.speed.toDouble()).toLong(), correction)
    StabilizationMatrix.compute(correction, file.zoom, inputWidth.toFloat(), inputHeight.toFloat(), stabilize)
  }

  override fun release() {
    super.release()
    GlPrograms.recycle(composite)
    blur?.delete()
  }
}

@OptIn(UnstableApi::class)
private class BackgroundBlur(amount: Float, private val useHdr: Boolean) {
  private val downsample = program(DOWNSAMPLE_SHADER)
  private val separable = program(BLUR_SHADER)
  private val stepTexels = 0.75f + 2.25f * amount
  private val texel = FloatArray(2)
  private val step = FloatArray(2)
  private val savedFramebuffer = IntArray(1)
  private val savedViewport = IntArray(4)
  private val textures = IntArray(3)
  private val framebuffers = IntArray(3)
  private var width = 0
  private var height = 0

  fun configure(inputWidth: Int, inputHeight: Int) {
    val scale = min(1f, BLUR_LONG_SIDE / max(inputWidth, inputHeight).toFloat())
    val nextWidth = max(2, (inputWidth * scale).roundToInt())
    val nextHeight = max(2, (inputHeight * scale).roundToInt())
    if (nextWidth == width && nextHeight == height) return
    release()
    width = nextWidth
    height = nextHeight
    for (index in textures.indices) {
      textures[index] = GlUtil.createTexture(width, height, useHdr)
      framebuffers[index] = GlUtil.createFboForTexture(textures[index])
    }
  }

  fun render(inputTexId: Int): Int {
    GLES20.glGetIntegerv(GLES20.GL_FRAMEBUFFER_BINDING, savedFramebuffer, 0)
    GLES20.glGetIntegerv(GLES20.GL_VIEWPORT, savedViewport, 0)
    GLES20.glViewport(0, 0, width, height)
    texel[0] = 1f / width
    texel[1] = 1f / height
    pass(downsample, inputTexId, 0) { downsample.setFloatsUniform("uTexel", texel) }
    step[0] = stepTexels / width
    step[1] = 0f
    pass(separable, textures[0], 1) { separable.setFloatsUniform("uStep", step) }
    step[0] = 0f
    step[1] = stepTexels / height
    pass(separable, textures[1], 2) { separable.setFloatsUniform("uStep", step) }
    GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, savedFramebuffer[0])
    GLES20.glViewport(savedViewport[0], savedViewport[1], savedViewport[2], savedViewport[3])
    return textures[2]
  }

  private inline fun pass(program: GlProgram, sourceTexId: Int, target: Int, setUniforms: () -> Unit) {
    GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, framebuffers[target])
    program.use()
    program.setSamplerTexIdUniform("uTexSampler", sourceTexId, 0)
    setUniforms()
    program.bindAttributesAndUniforms()
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    GlUtil.checkGlError()
  }

  fun release() {
    if (width == 0) return
    for (index in textures.indices) {
      GlUtil.deleteFbo(framebuffers[index])
      GlUtil.deleteTexture(textures[index])
    }
    width = 0
    height = 0
  }

  fun delete() {
    release()
    GlPrograms.recycle(downsample)
    GlPrograms.recycle(separable)
  }
}

object FramingMatrix {
  fun compute(
    outputWidth: Float,
    outputHeight: Float,
    inputWidth: Float,
    inputHeight: Float,
    framing: SegmentFraming,
    values: FloatArray,
    out: FloatArray,
    edge: FloatArray,
  ): Boolean {
    val crop = framing.crop
    val spanX = (1 - crop[0] - crop[2]).coerceAtLeast(0.01f)
    val spanY = (1 - crop[1] - crop[3]).coerceAtLeast(0.01f)
    val croppedWidth = inputWidth * spanX
    val croppedHeight = inputHeight * spanY
    val fit = min(outputWidth / croppedWidth, outputHeight / croppedHeight) * values[2].coerceAtLeast(0.01f)
    val width = croppedWidth * fit
    val height = croppedHeight * fit
    val centerX = values[0] * outputWidth
    val centerY = values[1] * outputHeight
    val radians = Math.toRadians(values[3].toDouble())
    val cosine = cos(radians).toFloat()
    val sine = sin(radians).toFloat()
    val flipX = if (framing.flipX) -1f else 1f
    val flipY = if (framing.flipY) -1f else 1f
    val qxU = flipX * cosine * outputWidth / width
    val qxV = flipX * -sine * outputHeight / width
    val qxC = flipX * (-cosine * centerX + sine * (outputHeight - centerY)) / width
    val qyU = flipY * -sine * outputWidth / height
    val qyV = flipY * -cosine * outputHeight / height
    val qyC = flipY * (sine * centerX + cosine * (outputHeight - centerY)) / height
    out[0] = spanX * qxU
    out[1] = -spanY * qyU
    out[2] = 0f
    out[3] = spanX * qxV
    out[4] = -spanY * qyV
    out[5] = 0f
    out[6] = crop[0] + spanX * (qxC + 0.5f)
    out[7] = (1 - crop[1]) - spanY * (qyC + 0.5f)
    out[8] = 1f
    edge[0] = spanX / width
    edge[1] = spanY / height
    if (values[4] < 1f) return false
    return covers(out, crop, 0f, 0f) && covers(out, crop, 1f, 0f) && covers(out, crop, 0f, 1f) && covers(out, crop, 1f, 1f)
  }

  private fun covers(matrix: FloatArray, crop: FloatArray, u: Float, v: Float): Boolean {
    val x = matrix[0] * u + matrix[3] * v + matrix[6]
    val y = matrix[1] * u + matrix[4] * v + matrix[7]
    return x >= crop[0] - EPSILON && x <= 1 - crop[2] + EPSILON && y >= crop[3] - EPSILON && y <= 1 - crop[1] + EPSILON
  }

  private const val EPSILON = 1e-4f
}

private const val BLUR_LONG_SIDE = 180f

@OptIn(UnstableApi::class)
private fun program(fragmentShader: String): GlProgram = GlPrograms.acquire(VERTEX_SHADER, fragmentShader)

private const val VERTEX_SHADER = """#version 100
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

private const val PRECISION = """#version 100
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
"""

private const val COMPOSITE_BODY = """
uniform sampler2D uTexSampler;
uniform sampler2D uBlur;
uniform mat3 uToSource;
uniform mat3 uStabilize;
uniform vec4 uCropRect;
uniform vec2 uEdge;
uniform vec4 uFill;
uniform vec4 uBackground;
uniform float uOpacity;
varying vec2 vTexSamplingCoord;
void main() {
  vec2 source = (uToSource * vec3(vTexSamplingCoord, 1.0)).xy;
  vec2 inside = min(source - uCropRect.xy, uCropRect.zw - source) / uEdge;
  float coverage = clamp(min(inside.x, inside.y) + 0.5, 0.0, 1.0) * uOpacity;
#ifdef MASK
  vec2 picture = clamp(source, uCropRect.xy, uCropRect.zw);
  coverage *= maskCoverage(vec2(picture.x, 1.0 - picture.y), uEdge.x);
#endif
  vec3 blurred = texture2D(uBlur, (uStabilize * vec3(vTexSamplingCoord * uFill.xy + uFill.zw, 1.0)).xy).rgb;
  vec3 background = mix(uBackground.rgb, blurred, uBackground.a);
  vec3 foreground = texture2D(uTexSampler, (uStabilize * vec3(clamp(source, uCropRect.xy, uCropRect.zw), 1.0)).xy).rgb;
  gl_FragColor = vec4(mix(background, foreground, coverage), 1.0);
}
"""

private const val COMPOSITE_SHADER = PRECISION + COMPOSITE_BODY

private const val MASKED_COMPOSITE_SHADER = PRECISION + "#define MASK\n" + MaskShader.GLSL + COMPOSITE_BODY

private const val DOWNSAMPLE_SHADER = PRECISION + """
uniform sampler2D uTexSampler;
uniform vec2 uTexel;
varying vec2 vTexSamplingCoord;
void main() {
  vec3 sum = vec3(0.0);
  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      vec2 offset = (vec2(float(x), float(y)) + 0.5) / 4.0 - 0.5;
      sum += texture2D(uTexSampler, vTexSamplingCoord + offset * uTexel).rgb;
    }
  }
  gl_FragColor = vec4(sum / 16.0, 1.0);
}
"""

private const val BLUR_SHADER = PRECISION + """
uniform sampler2D uTexSampler;
uniform vec2 uStep;
varying vec2 vTexSamplingCoord;
void main() {
  vec3 sum = texture2D(uTexSampler, vTexSamplingCoord).rgb * 0.2042;
  sum += (texture2D(uTexSampler, vTexSamplingCoord + uStep).rgb + texture2D(uTexSampler, vTexSamplingCoord - uStep).rgb) * 0.1802;
  sum += (texture2D(uTexSampler, vTexSamplingCoord + 2.0 * uStep).rgb + texture2D(uTexSampler, vTexSamplingCoord - 2.0 * uStep).rgb) * 0.1238;
  sum += (texture2D(uTexSampler, vTexSamplingCoord + 3.0 * uStep).rgb + texture2D(uTexSampler, vTexSamplingCoord - 3.0 * uStep).rgb) * 0.0663;
  sum += (texture2D(uTexSampler, vTexSamplingCoord + 4.0 * uStep).rgb + texture2D(uTexSampler, vTexSamplingCoord - 4.0 * uStep).rgb) * 0.0276;
  gl_FragColor = vec4(sum, 1.0);
}
"""
