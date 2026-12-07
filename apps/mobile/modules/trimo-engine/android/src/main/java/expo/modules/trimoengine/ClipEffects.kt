package expo.modules.trimoengine

import android.content.Context
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram

data class EngineEffect(val kind: String, val intensity: Float)

// One pass on the framed clip, only for clips with an effect (ADR 10). The shaders mirror ClipEffects.swift and the web engine's effect.ts.
@OptIn(UnstableApi::class)
object ClipEffects {
  private val defines = mapOf(
    "glitch" to "GLITCH",
    "shake" to "SHAKE",
    "flash" to "FLASH",
    "zoomPulse" to "ZOOM_PULSE",
    "vhs" to "VHS",
    "motionBlur" to "MOTION_BLUR",
    "vignette" to "VIGNETTE",
    "sparkle" to "SPARKLE",
    "mirror" to "MIRROR",
  )

  fun applies(effect: EngineEffect?) = effect != null && effect.intensity > 0f && defines.containsKey(effect.kind)

  fun forSegment(segment: () -> EngineSegment): List<Effect> {
    val effect = segment().effect
    if (effect == null || !applies(effect)) return emptyList()
    return listOf(ClipEffect(segment, defines.getValue(effect.kind)))
  }
}

@OptIn(UnstableApi::class)
private class ClipEffect(private val segment: () -> EngineSegment, private val define: String) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    EffectShaderProgram(segment, define, useHdr)
}

@OptIn(UnstableApi::class)
private class EffectShaderProgram(
  private val segment: () -> EngineSegment,
  define: String,
  useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, 1) {
  private val startUs = segment().startUs
  private val program = GlPrograms.acquire(VERTEX_SHADER, "#version 100\n#define $define\n$FRAGMENT_SHADER")
  private val params = FloatArray(4)

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    params[0] = inputWidth.toFloat()
    params[1] = inputHeight.coerceAtLeast(1).toFloat()
    return Size(inputWidth, inputHeight)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    params[2] = (presentationTimeUs - startUs).coerceAtLeast(0L) / 1_000_000f
    params[3] = segment().effect?.intensity ?: 0f
    program.use()
    program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
    program.setFloatsUniform("uParams", params)
    program.bindAttributesAndUniforms()
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    GlUtil.checkGlError()
  }

  override fun release() {
    super.release()
    GlPrograms.recycle(program)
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

// uParams: canvas width and height in pixels, seconds since the clip starts, intensity. Coordinates point down like the other engines'.
private const val FRAGMENT_SHADER = """
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexSampler;
uniform vec4 uParams;
varying vec2 vTexSamplingCoord;

vec3 tap(vec2 p) {
  p = clamp(p, 0.0, 1.0);
  return texture2D(uTexSampler, vec2(p.x, 1.0 - p.y)).rgb;
}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float luma(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 uv = vec2(vTexSamplingCoord.x, 1.0 - vTexSamplingCoord.y);
  vec2 size = uParams.xy;
  float t = uParams.z;
  float k = uParams.w;
  vec3 color;
#if defined(GLITCH)
  float seed = floor(t * 10.0);
  float burst = step(0.45, hash(vec2(seed, 7.0)));
  float band = floor(uv.y * 18.0);
  float shift = (hash(vec2(band, seed + 31.0)) - 0.5) * 0.16 * k * burst * step(0.6, hash(vec2(band, seed)));
  float split = 0.012 * k * (0.35 + burst);
  vec2 p = vec2(uv.x + shift, uv.y);
  color = vec3(tap(p + vec2(split, 0.0)).r, tap(p).g, tap(p - vec2(split, 0.0)).b);
#elif defined(SHAKE)
  float amount = 0.035 * k;
  vec2 offset = amount * vec2(
    0.6 * sin(t * 41.0) + 0.4 * sin(t * 27.0 + 1.7),
    0.6 * sin(t * 37.0 + 0.5) + 0.4 * sin(t * 23.0 + 2.9));
  color = tap((uv - 0.5) * (1.0 - 2.0 * amount) + 0.5 + offset);
#elif defined(FLASH)
  float decay = 1.0 - fract(t / 0.8);
  decay *= decay;
  color = mix(tap(uv), vec3(1.0), k * decay * decay);
#elif defined(ZOOM_PULSE)
  float decay = 1.0 - fract(t / 0.6);
  color = tap((uv - 0.5) / (1.0 + 0.18 * k * decay * decay * decay) + 0.5);
#elif defined(VHS)
  vec2 p = vec2(uv.x + 0.004 * k * sin(uv.y * 24.0 + t * 6.0), uv.y);
  float bleed = 0.006 * k;
  color = vec3(tap(p + vec2(bleed, 0.0)).r, tap(p).g, tap(p - vec2(bleed, 0.0)).b);
  color = mix(color, vec3(luma(color)), 0.25 * k);
  color *= 1.0 - 0.3 * k * (0.5 + 0.5 * cos(uv.y * 1507.9645));
  color += (hash(floor(uv * size * 0.5) + floor(t * 24.0) * vec2(17.0, 59.0)) - 0.5) * 0.18 * k;
#elif defined(MOTION_BLUR)
  float reach = 0.05 * k;
  color = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    color += tap(vec2(uv.x + (float(i) / 8.0 - 0.5) * reach, uv.y));
  }
  color /= 9.0;
#elif defined(VIGNETTE)
  vec2 aspect = vec2(size.x / size.y, 1.0);
  float reach = length((uv - 0.5) * aspect) / length(0.5 * aspect);
  color = tap(uv) * (1.0 - 0.85 * k * smoothstep(0.35, 1.0, reach));
#elif defined(SPARKLE)
  color = tap(uv);
  vec2 g = vec2(0.012 * size.y / size.x, 0.012);
  vec3 glow = max(tap(uv + g) - 0.6, 0.0) + max(tap(uv - g) - 0.6, 0.0)
    + max(tap(uv + vec2(g.x, -g.y)) - 0.6, 0.0) + max(tap(uv + vec2(-g.x, g.y)) - 0.6, 0.0);
  vec2 cells = uv * size / (min(size.x, size.y) / 14.0);
  vec2 cell = floor(cells);
  float h = hash(cell);
  vec2 s = fract(cells) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.5;
  float wave = 0.5 + 0.5 * sin(t * 6.0 + h * 40.0);
  wave = wave * wave * wave;
  float star = max(0.0, 1.0 - abs(s.x) * 12.0) * max(0.0, 1.0 - abs(s.y) * 2.5)
    + max(0.0, 1.0 - abs(s.y) * 12.0) * max(0.0, 1.0 - abs(s.x) * 2.5);
  star *= wave * wave * step(0.82, h) * smoothstep(0.35, 0.8, luma(color));
  color += k * (glow * 0.6 + star * 1.2);
#elif defined(MIRROR)
  color = mix(tap(uv), tap(vec2(0.5 - abs(uv.x - 0.5), uv.y)), k);
#endif
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
"""
