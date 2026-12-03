package expo.modules.trimoengine

import android.content.Context
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram

@OptIn(UnstableApi::class)
class TransitionEffect private constructor(
  private val windows: Array<TransitionWindow>,
  private val top: Boolean,
) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    TransitionShaderProgram(windows, top, useHdr)

  companion object {
    fun forSegment(segments: List<EngineSegment>, index: Int): List<TransitionEffect> {
      val top = MainTrack.laneOf(index) == MainTrack.TOP_LANE
      val windows = MainTrack.windowsOf(segments, index)
        .filter { it.transition.kind == "blur" || (it.transition.kind == "wipe" && top) }
      return if (windows.isEmpty()) emptyList() else listOf(TransitionEffect(windows.toTypedArray(), top))
    }
  }
}

@OptIn(UnstableApi::class)
private class TransitionShaderProgram(
  private val windows: Array<TransitionWindow>,
  private val top: Boolean,
  useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, 1) {
  private val program = GlProgram(VERTEX_SHADER, FRAGMENT_SHADER).apply {
    setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
  }
  private val blur = FloatArray(2)
  private val wipe = FloatArray(2)
  private var aspect = 1f

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    aspect = inputWidth.toFloat() / inputHeight.coerceAtLeast(1)
    return Size(inputWidth, inputHeight)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    blur[0] = 0f
    blur[1] = 0f
    wipe[0] = 0f
    wipe[1] = 0f
    for (window in windows) {
      if (presentationTimeUs < window.fromUs || presentationTimeUs >= window.toUs) continue
      val progress = window.progress(presentationTimeUs)
      if (window.transition.kind == "blur") {
        blur[0] = MAX_BLUR * if (window.incoming) 1 - progress else progress
        blur[1] = blur[0] * aspect
      } else if (top) {
        wipe[0] = -WIPE_EDGE + progress * (1 + 2 * WIPE_EDGE)
        wipe[1] = if (window.incoming) 1f else -1f
      }
    }
    program.use()
    program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
    program.setFloatsUniform("uBlur", blur)
    program.setFloatsUniform("uWipe", wipe)
    program.setFloatUniform("uWipeEdge", WIPE_EDGE)
    program.bindAttributesAndUniforms()
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    GlUtil.checkGlError()
  }

  override fun release() {
    super.release()
    program.delete()
  }

  private companion object {
    const val MAX_BLUR = 0.04f
    const val WIPE_EDGE = 0.02f
  }
}

private const val VERTEX_SHADER = """#version 100
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

// A golden-angle disc of 16 taps: one pass, no extra framebuffers, only while a blur transition runs.
private const val FRAGMENT_SHADER = """#version 100
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexSampler;
uniform vec2 uBlur;
uniform vec2 uWipe;
uniform float uWipeEdge;
varying vec2 vTexSamplingCoord;
void main() {
  vec3 color;
  if (uBlur.x > 0.0) {
    color = vec3(0.0);
    for (int tap = 0; tap < 16; tap++) {
      float radius = sqrt((float(tap) + 0.5) / 16.0);
      float angle = float(tap) * 2.39996;
      vec2 offset = vec2(cos(angle), sin(angle)) * radius * uBlur;
      color += texture2D(uTexSampler, clamp(vTexSamplingCoord + offset, 0.0, 1.0)).rgb;
    }
    color /= 16.0;
  } else {
    color = texture2D(uTexSampler, vTexSamplingCoord).rgb;
  }
  float alpha = 1.0;
  if (uWipe.y != 0.0) {
    float reached = smoothstep(uWipe.x - uWipeEdge, uWipe.x + uWipeEdge, vTexSamplingCoord.x);
    alpha = uWipe.y > 0.0 ? 1.0 - reached : reached;
  }
  gl_FragColor = vec4(color, alpha);
}
"""
