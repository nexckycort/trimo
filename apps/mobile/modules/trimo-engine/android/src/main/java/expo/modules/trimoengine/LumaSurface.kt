package expo.modules.trimoengine

import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import androidx.annotation.OptIn
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

class LumaSize(codedWidth: Int, codedHeight: Int, rotation: Int, val rawLuma: Boolean) {
  private val sideways = rotation % 180 != 0
  private val uprightWidth = if (sideways) codedHeight else codedWidth
  private val uprightHeight = if (sideways) codedWidth else codedHeight
  private val factor = max(1f, max(uprightWidth, uprightHeight).toFloat() / MAX_SIDE)
  val width = max(1, (uprightWidth / factor).roundToInt())
  val height = max(1, (uprightHeight / factor).roundToInt())
  val taps = ceil(if (rawLuma) factor else factor / 2).toInt().coerceIn(1, MAX_TAPS)
  val upright = when (rotation) {
    90 -> floatArrayOf(0f, 1f, 0f, 1f, 0f, 0f, 0f, 0f, 1f)
    180 -> floatArrayOf(-1f, 0f, 0f, 0f, 1f, 0f, 1f, 0f, 1f)
    270 -> floatArrayOf(0f, -1f, 0f, -1f, 0f, 0f, 1f, 1f, 1f)
    else -> floatArrayOf(1f, 0f, 0f, 0f, -1f, 0f, 0f, 1f, 1f)
  }

  companion object {
    const val MAX_SIDE = 320
    const val MAX_TAPS = 12
  }
}

object LumaShaders {
  fun vertex(size: LumaSize) = if (size.rawLuma) RAW_VERTEX else CONVERTED_VERTEX

  fun fragment(size: LumaSize) = (if (size.rawLuma) RAW_HEADER else CONVERTED_HEADER) +
    BODY.replace("TAPS_VALUE", size.taps.toString())
      .replace("SAMPLE", if (size.rawLuma) "texture(uTexture, at).r" else "dot(texture2D(uTexture, at).rgb, vec3(0.299, 0.587, 0.114))")
      .replace("OUTPUT", if (size.rawLuma) "outColor" else "gl_FragColor")

  private const val RAW_VERTEX = """#version 300 es
in vec4 aFramePosition;
void main() {
  gl_Position = aFramePosition;
}
"""

  private const val CONVERTED_VERTEX = """
attribute vec4 aFramePosition;
void main() {
  gl_Position = aFramePosition;
}
"""

  private const val RAW_HEADER = """#version 300 es
#extension GL_OES_EGL_image_external_essl3 : require
#extension GL_EXT_YUV_target : require
precision highp float;
uniform __samplerExternal2DY2YEXT uTexture;
out vec4 outColor;
"""

  private const val CONVERTED_HEADER = """
#extension GL_OES_EGL_image_external : require
precision highp float;
uniform samplerExternalOES uTexture;
"""

  private const val BODY = """uniform mat4 uTextureMatrix;
uniform mat3 uUpright;
uniform vec2 uOutput;
uniform vec2 uTap;
const int TAPS = TAPS_VALUE;
void main() {
  vec2 center = gl_FragCoord.xy / uOutput;
  float sum = 0.0;
  for (int y = 0; y < TAPS; y++) {
    for (int x = 0; x < TAPS; x++) {
      vec2 upright = center + (vec2(float(x), float(y)) - 0.5 * float(TAPS - 1)) * uTap;
      vec2 at = (uTextureMatrix * vec4((uUpright * vec3(upright, 1.0)).xy, 0.0, 1.0)).xy;
      sum += SAMPLE;
    }
  }
  float luma = sum * 255.0 / float(TAPS * TAPS);
  OUTPUT = vec4(floor(luma) / 255.0, fract(luma), 0.0, 1.0);
}
"""
}

@OptIn(UnstableApi::class)
class LumaSurface(codedWidth: Int, codedHeight: Int, rotation: Int) : AutoCloseable {
  private val size = LumaSize(codedWidth, codedHeight, rotation, GlUtil.isYuvTargetExtensionSupported())
  val width = size.width
  val height = size.height
  private val display = GlUtil.getDefaultEglDisplay()
  private val context = GlUtil.createEglContext(EGL14.EGL_NO_CONTEXT, display, if (size.rawLuma) 3 else 2, GlUtil.EGL_CONFIG_ATTRIBUTES_RGBA_8888)
  private val placeholder = GlUtil.createFocusedPlaceholderEglSurface(context, display)
  private val inputTexture = GlUtil.createExternalTexture()
  private val outputTexture = GlUtil.createTexture(width, height, false)
  private val framebuffer = GlUtil.createFboForTexture(outputTexture)
  private val program = GlProgram(LumaShaders.vertex(size), LumaShaders.fragment(size)).apply {
    setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
    setExternalTexturesRequireNearestSampling(size.rawLuma)
  }
  private val output = floatArrayOf(width.toFloat(), height.toFloat())
  private val tap = floatArrayOf(1f / (width * size.taps), 1f / (height * size.taps))
  private val textureMatrix = FloatArray(16)
  private val pixels = ByteBuffer.allocateDirect(width * height * 4).order(ByteOrder.nativeOrder())
  private val callbacks = HandlerThread("TrimoMotionFrames").apply { start() }
  private val rendered = Semaphore(0)
  private val texture = SurfaceTexture(inputTexture).apply {
    setOnFrameAvailableListener({ rendered.release() }, Handler(callbacks.looper))
  }
  val surface = Surface(texture)

  fun read(out: FloatArray) {
    check(rendered.tryAcquire(FRAME_TIMEOUT_MS, TimeUnit.MILLISECONDS)) { "The decoder rendered no frame" }
    texture.updateTexImage()
    texture.getTransformMatrix(textureMatrix)
    GlUtil.focusFramebufferUsingCurrentContext(framebuffer, width, height)
    program.use()
    program.setSamplerTexIdUniform("uTexture", inputTexture, 0)
    program.setFloatsUniform("uTextureMatrix", textureMatrix)
    program.setFloatsUniform("uUpright", size.upright)
    program.setFloatsUniform("uOutput", output)
    program.setFloatsUniform("uTap", tap)
    program.bindAttributesAndUniforms()
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    pixels.rewind()
    GLES20.glReadPixels(0, 0, width, height, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixels)
    GlUtil.checkGlError()
    for (index in out.indices) {
      val at = index * 4
      out[index] = (pixels.get(at).toInt() and 0xff) + (pixels.get(at + 1).toInt() and 0xff) / 255f
    }
  }

  override fun close() {
    surface.release()
    texture.release()
    callbacks.quitSafely()
    program.delete()
    GlUtil.deleteFbo(framebuffer)
    GlUtil.deleteTexture(outputTexture)
    GlUtil.deleteTexture(inputTexture)
    if (placeholder != EGL14.EGL_NO_SURFACE) GlUtil.destroyEglSurface(display, placeholder)
    GlUtil.destroyEglContext(display, context)
  }

  private companion object {
    const val FRAME_TIMEOUT_MS = 2_500L
  }
}
