package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import androidx.annotation.OptIn
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import kotlin.math.ceil

@OptIn(UnstableApi::class)
class ShotSurface(private val upright: Size, rotation: Int, shots: List<VideoShot>) : AutoCloseable {
  private val taps = shots.maxOf { ceil(upright.width * it.cropWidth / it.sizeIn(upright).width / 2).toInt() }.coerceIn(1, MAX_TAPS)
  private val display = GlUtil.getDefaultEglDisplay()
  private val context = GlUtil.createEglContext(EGL14.EGL_NO_CONTEXT, display, 2, GlUtil.EGL_CONFIG_ATTRIBUTES_RGBA_8888)
  private val placeholder = GlUtil.createFocusedPlaceholderEglSurface(context, display)
  private val inputTexture = GlUtil.createExternalTexture()
  private val program = GlProgram(VERTEX_SHADER, FRAGMENT_SHADER.replace("TAPS_VALUE", "$taps")).apply {
    setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
  }
  private val turn = uprightMatrix(rotation)
  private val textureMatrix = FloatArray(16)
  private val callbacks = HandlerThread("TrimoShots").apply { start() }
  private val rendered = Semaphore(0)
  private val texture = SurfaceTexture(inputTexture).apply {
    setOnFrameAvailableListener({ rendered.release() }, Handler(callbacks.looper))
  }
  val surface = Surface(texture)

  fun latch() {
    check(rendered.tryAcquire(FRAME_TIMEOUT_MS, TimeUnit.MILLISECONDS)) { "The decoder rendered no frame" }
    texture.updateTexImage()
    texture.getTransformMatrix(textureMatrix)
  }

  fun draw(shot: VideoShot): Bitmap {
    val size = shot.sizeIn(upright)
    val outputTexture = GlUtil.createTexture(size.width, size.height, false)
    val framebuffer = GlUtil.createFboForTexture(outputTexture)
    try {
      GlUtil.focusFramebufferUsingCurrentContext(framebuffer, size.width, size.height)
      program.use()
      program.setSamplerTexIdUniform("uTexture", inputTexture, 0)
      program.setFloatsUniform("uTextureMatrix", textureMatrix)
      program.setFloatsUniform("uUpright", turn)
      program.setFloatsUniform("uOutput", floatArrayOf(size.width.toFloat(), size.height.toFloat()))
      program.setFloatsUniform("uCrop", floatArrayOf(shot.left.toFloat(), shot.top.toFloat(), shot.cropWidth, shot.cropHeight))
      program.bindAttributesAndUniforms()
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      val pixels = ByteBuffer.allocateDirect(size.width * size.height * 4).order(ByteOrder.nativeOrder())
      GLES20.glReadPixels(0, 0, size.width, size.height, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixels)
      GlUtil.checkGlError()
      pixels.rewind()
      return Bitmap.createBitmap(size.width, size.height, Bitmap.Config.ARGB_8888).apply { copyPixelsFromBuffer(pixels) }
    } finally {
      GlUtil.deleteFbo(framebuffer)
      GlUtil.deleteTexture(outputTexture)
    }
  }

  override fun close() {
    surface.release()
    texture.release()
    callbacks.quitSafely()
    program.delete()
    GlUtil.deleteTexture(inputTexture)
    if (placeholder != EGL14.EGL_NO_SURFACE) GlUtil.destroyEglSurface(display, placeholder)
    GlUtil.destroyEglContext(display, context)
  }

  private fun uprightMatrix(rotation: Int) = when (rotation) {
    90 -> floatArrayOf(0f, 1f, 0f, 1f, 0f, 0f, 0f, 0f, 1f)
    180 -> floatArrayOf(-1f, 0f, 0f, 0f, 1f, 0f, 1f, 0f, 1f)
    270 -> floatArrayOf(0f, -1f, 0f, -1f, 0f, 0f, 1f, 1f, 1f)
    else -> floatArrayOf(1f, 0f, 0f, 0f, -1f, 0f, 0f, 1f, 1f)
  }

  private companion object {
    const val FRAME_TIMEOUT_MS = 2_500L
    const val MAX_TAPS = 6

    const val VERTEX_SHADER = """
attribute vec4 aFramePosition;
void main() {
  gl_Position = aFramePosition;
}
"""

    const val FRAGMENT_SHADER = """
#extension GL_OES_EGL_image_external : require
precision highp float;
uniform samplerExternalOES uTexture;
uniform mat4 uTextureMatrix;
uniform mat3 uUpright;
uniform vec2 uOutput;
uniform vec4 uCrop;
const int TAPS = TAPS_VALUE;
void main() {
  vec3 sum = vec3(0.0);
  for (int y = 0; y < TAPS; y++) {
    for (int x = 0; x < TAPS; x++) {
      vec2 offset = (vec2(float(x), float(y)) + 0.5) / float(TAPS) - 0.5;
      vec2 upright = uCrop.xy + (gl_FragCoord.xy + offset) / uOutput * uCrop.zw;
      vec2 at = (uTextureMatrix * vec4((uUpright * vec3(upright, 1.0)).xy, 0.0, 1.0)).xy;
      sum += texture2D(uTexture, at).rgb;
    }
  }
  gl_FragColor = vec4(sum / float(TAPS * TAPS), 1.0);
}
"""
  }
}
