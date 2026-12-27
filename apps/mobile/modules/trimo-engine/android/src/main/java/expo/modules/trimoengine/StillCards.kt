package expo.modules.trimoengine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.opengl.GLES20
import android.os.Build
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import java.io.File
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.FutureTask
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

// Each compositor input costs a frame processor of its own, so a crowd of plain pictures on top is drawn in one pass instead (ADR 21).
@OptIn(UnstableApi::class)
object StillCards {
  private const val MAX_COMPOSITOR_LANES = 4

  fun indicesIn(overlays: List<EngineOverlay>): IntRange {
    val first = overlays.indexOfLast { !isPlainPicture(it) } + 1
    val top = overlays.drop(first)
    return if (top.any { it.run != null } || OverlayLayers.lanes(top).size > MAX_COMPOSITOR_LANES) first..overlays.lastIndex else IntRange.EMPTY
  }

  fun effects(live: LiveTimeline, indices: IntRange, outputSize: Size, exporting: Boolean): List<Effect> =
    if (indices.isEmpty()) emptyList() else listOf(StillCardsEffect(live, indices, outputSize, exporting))

  private fun isPlainPicture(overlay: EngineOverlay) =
    overlay.isImage &&
      overlay.pictures.all { it.startsWith("file:") } &&
      !overlay.look.needsShader &&
      overlay.look.adjust.isColorNeutral
}

@OptIn(UnstableApi::class)
private class StillCardsEffect(
  private val live: LiveTimeline,
  private val indices: IntRange,
  private val outputSize: Size,
  private val exporting: Boolean,
) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    StillCardsProgram(live, indices, CardPictures(live.timeline.overlays.slice(indices), outputSize, exporting), useHdr)
}

// Decoded ahead in the order they appear, and by whoever needs one first: a crowd of hundreds would block the caller for seconds.
@OptIn(UnstableApi::class)
private class CardPictures(cards: List<EngineOverlay>, outputSize: Size, private val exporting: Boolean) {
  private val loader = Executors.newFixedThreadPool(LOADERS)
  private val uses = cards.flatMap { card -> card.pictures.distinct().map { it to card } }.groupBy({ it.first }, { it.second })
  private val compact = uses.size > MANY
  private val loading = uses.mapValues { (uri, used) ->
    FutureTask { picture(uri, textureSize(used.first(), used.maxOf { it.maxScale } * outputSize.width)) }
  }
  val uris = uses.entries.sortedBy { (_, used) -> used.minOf { it.startUs } }.map { it.key }

  init {
    uris.forEach { loader.execute(loading.getValue(it)) }
  }

  fun isReady(uri: String) = loading.getValue(uri).isDone

  fun take(uri: String): Bitmap? {
    val task = loading.getValue(uri)
    task.run()
    return try {
      task.get()
    } catch (error: ExecutionException) {
      val cause = error.cause ?: error
      if (exporting) throw VideoFrameProcessingException("Cannot decode $uri", cause)
      Log.w("TrimoStillCards", "Cannot decode $uri", cause)
      null
    }
  }

  fun release() {
    loader.shutdownNow()
  }

  // GLES 2.0 only mipmaps textures whose sides are powers of two, so the picture is stretched to one and drawn back at its own shape.
  private fun textureSize(card: EngineOverlay, shownWidth: Float): Size {
    val side = if (shownWidth > SHARP_WIDTH && max(card.width, card.height) > SMALL_SIDE) LARGE_SIDE else SMALL_SIDE
    if (side == SMALL_SIDE && !compact) return Size(side, side)
    val aspect = if (card.width > 0 && card.height > 0) card.width.toFloat() / card.height else 1f
    return when {
      aspect > ELONGATED -> Size(side, side / 2)
      aspect < 1 / ELONGATED -> Size(side / 2, side)
      else -> Size(side, side)
    }
  }

  private fun picture(uri: String, size: Size): Bitmap {
    val file = MediaSize.fileOf(uri)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      return ImageDecoder.decodeBitmap(ImageDecoder.createSource(file)) { decoder, _, _ ->
        decoder.setTargetSize(size.width, size.height)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        if (compact) decoder.memorySizePolicy = ImageDecoder.MEMORY_POLICY_LOW_RAM
      }
    }
    val decoded = sampled(file, max(size.width, size.height)) ?: error("Cannot decode $uri")
    return Bitmap.createScaledBitmap(decoded, size.width, size.height, true)
  }

  private fun sampled(file: File, side: Int): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    val sample = Integer.highestOneBit((max(bounds.outWidth, bounds.outHeight) / side).coerceAtLeast(1))
    return BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply {
      inSampleSize = sample
      if (compact) inPreferredConfig = Bitmap.Config.RGB_565
    })
  }

  private companion object {
    const val SMALL_SIDE = 512
    const val LARGE_SIDE = 1024
    const val SHARP_WIDTH = 640f
    const val ELONGATED = 1.5f
    const val LOADERS = 2
    const val MANY = 64
  }
}

@OptIn(UnstableApi::class)
private class StillCardsProgram(
  private val live: LiveTimeline,
  private val indices: IntRange,
  private val pictures: CardPictures,
  useHdr: Boolean,
) : BaseGlShaderProgram(useHdr, 1) {
  private val program = GlPrograms.acquire(StillCardsShaders.VERTEX, StillCardsShaders.FRAGMENT)
  private val pictureOf = pictures.uris.withIndex().associate { (index, uri) -> uri to index }
    .let { known ->
      Array(indices.count()) { card ->
        val shown = live.timeline.overlays[indices.first + card].pictures
        IntArray(shown.size) { known.getValue(shown[it]) }
      }
    }
  private var uploaded = 0
  private val textures = IntArray(pictures.uris.size) { UNLOADED }
  private val place = FloatArray(5)
  private val axes = FloatArray(4)
  private val center = FloatArray(4)
  private var canvasAspect = 1f

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    canvasAspect = inputWidth.toFloat() / inputHeight.coerceAtLeast(1)
    return Size(inputWidth, inputHeight)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    program.use()
    drawFrameBehind(inputTexId)
    GLES20.glEnable(GLES20.GL_BLEND)
    GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA)
    val overlays = live.timeline.overlays
    for (index in indices) {
      val overlay = overlays[index]
      if (presentationTimeUs < overlay.startUs || presentationTimeUs >= overlay.endUs) continue
      val shown = pictureOf[index - indices.first]
      val step = overlay.run?.let { ((presentationTimeUs - overlay.startUs) / it.everyUs).toInt() } ?: 0
      val texture = textureOf(shown[step.coerceIn(0, shown.lastIndex)])
      if (texture == UNREADABLE) continue
      put(overlay, presentationTimeUs)
      draw(texture, GLES20.GL_LINEAR_MIPMAP_LINEAR)
    }
    GLES20.glDisable(GLES20.GL_BLEND)
    uploadAhead()
    GlUtil.checkGlError()
  }

  override fun release() {
    super.release()
    pictures.release()
    textures.filter { it > UNREADABLE }.forEach(GlUtil::deleteTexture)
    GlPrograms.recycle(program)
  }

  private fun uploadAhead() {
    repeat(UPLOADS_PER_FRAME) {
      if (uploaded > textures.lastIndex || !pictures.isReady(pictures.uris[uploaded])) return
      textureOf(uploaded++)
    }
  }

  private fun textureOf(picture: Int): Int {
    if (textures[picture] == UNLOADED) {
      textures[picture] = pictures.take(pictures.uris[picture])?.let(::mipmapped) ?: UNREADABLE
    }
    return textures[picture]
  }

  private fun drawFrameBehind(inputTexId: Int) {
    axes[0] = 1f
    axes[1] = 0f
    axes[2] = 0f
    axes[3] = 1f
    center[0] = 0f
    center[1] = 0f
    center[2] = 1f
    center[3] = 1f
    draw(inputTexId, GLES20.GL_LINEAR)
  }

  private fun put(overlay: EngineOverlay, timeUs: Long) {
    if (overlay.keyframes.isEmpty) {
      place[0] = overlay.transform.x
      place[1] = overlay.transform.y
      place[2] = overlay.transform.scale
      place[3] = overlay.transform.rotation
      place[4] = overlay.transform.opacity
    } else {
      overlay.keyframes.evaluate(timeUs - overlay.startUs, place)
    }
    val width = place[2]
    val height = if (overlay.width > 0) width * overlay.height / overlay.width else width
    val turn = Math.toRadians(place[3].toDouble())
    val cos = cos(turn).toFloat()
    val sin = sin(turn).toFloat()
    axes[0] = width * cos
    axes[1] = -width * sin * canvasAspect
    axes[2] = height * sin
    axes[3] = height * cos * canvasAspect
    center[0] = place[0] * 2 - 1
    center[1] = 1 - place[1] * 2
    center[2] = -1f
    center[3] = place[4].coerceIn(0f, 1f)
  }

  // Binding a texture resets its filters, so the one that reads mipmaps goes last.
  private fun draw(texture: Int, minFilter: Int) {
    program.setSamplerTexIdUniform("uTexSampler", texture, 0)
    program.setFloatsUniform("uAxes", axes)
    program.setFloatsUniform("uCenter", center)
    program.bindAttributesAndUniforms()
    GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, minFilter)
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
  }

  private fun mipmapped(bitmap: Bitmap): Int {
    val texture = GlUtil.createTexture(bitmap)
    GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texture)
    GLES20.glGenerateMipmap(GLES20.GL_TEXTURE_2D)
    bitmap.recycle()
    return texture
  }

  private companion object {
    const val UNLOADED = -1
    const val UNREADABLE = 0
    const val UPLOADS_PER_FRAME = 2
  }
}

internal object StillCardsShaders {
  // uCenter: x and y in clip space, 1 for a frame or -1 for a bitmap (its first row is the top one), opacity.
  const val VERTEX = """#version 100
attribute vec4 aFramePosition;
uniform vec4 uAxes;
uniform vec4 uCenter;
varying vec2 vTexSamplingCoord;
varying float vOpacity;
void main() {
  vOpacity = uCenter.w;
  gl_Position = vec4(uCenter.xy + aFramePosition.x * uAxes.xy + aFramePosition.y * uAxes.zw, 0.0, 1.0);
  vTexSamplingCoord = vec2(aFramePosition.x, aFramePosition.y * uCenter.z) * 0.5 + 0.5;
}
"""

  const val FRAGMENT = """#version 100
precision mediump float;
uniform sampler2D uTexSampler;
varying vec2 vTexSamplingCoord;
varying float vOpacity;
void main() {
  gl_FragColor = texture2D(uTexSampler, vTexSamplingCoord) * vOpacity;
}
"""
}
