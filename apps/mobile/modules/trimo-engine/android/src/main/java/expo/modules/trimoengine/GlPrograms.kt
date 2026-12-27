package expo.modules.trimoengine

import android.graphics.Bitmap
import android.opengl.EGL14
import android.opengl.EGLContext
import androidx.annotation.OptIn
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.UnstableApi
import java.util.IdentityHashMap

// Media3 rebuilds every effect at each cut; reusing programs and LUT textures per GL context avoids a compile and upload hitch there.
@OptIn(UnstableApi::class)
object GlPrograms {
  private class Pool(val context: EGLContext) {
    val free = HashMap<Pair<String, String>, ArrayDeque<GlProgram>>()
    val keys = IdentityHashMap<GlProgram, Pair<String, String>>()
    val luts = HashMap<String, Int>()
  }

  private val pools = ThreadLocal<Pool>()

  fun acquire(vertexShader: String, fragmentShader: String): GlProgram {
    val pool = pool()
    val key = vertexShader to fragmentShader
    val program = pool.free[key]?.removeLastOrNull() ?: GlProgram(vertexShader, fragmentShader).apply {
      setBufferAttribute("aFramePosition", GlUtil.getNormalizedCoordinateBounds(), GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE)
    }
    pool.keys[program] = key
    return program
  }

  fun recycle(program: GlProgram) {
    val pool = pool()
    val key = pool.keys.remove(program) ?: return program.delete()
    pool.free.getOrPut(key) { ArrayDeque() }.addLast(program)
  }

  fun lutTexture(uri: String, bitmap: Bitmap): Int = pool().luts.getOrPut(uri) { GlUtil.createTexture(bitmap) }

  private fun pool(): Pool {
    val context = EGL14.eglGetCurrentContext()
    pools.get()?.takeIf { it.context == context }?.let { return it }
    return Pool(context).also { pools.set(it) }
  }
}

internal const val VERTEX_SHADER = """#version 100
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""
