package expo.modules.trimoengine

import android.graphics.Bitmap
import android.graphics.Matrix
import android.opengl.GLES20
import android.os.Process
import androidx.annotation.OptIn
import androidx.media3.common.GlTextureInfo
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlRect
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.ByteBufferGlEffect
import androidx.media3.effect.MatrixTransformation
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.SettableFuture
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.Segmentation
import com.google.mlkit.vision.segmentation.SegmentationMask
import com.google.mlkit.vision.segmentation.Segmenter
import com.google.mlkit.vision.segmentation.selfie.SelfieSegmenterOptions
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.ArrayDeque
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

object PersonSegmenter {
  val executor: ExecutorService by lazy {
    Executors.newSingleThreadExecutor { task ->
      Thread({
        // BACKGROUND itself moves the thread to the background cgroup (little cores, high timer slack), which slows inference several times.
        Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND + Process.THREAD_PRIORITY_MORE_FAVORABLE)
        task.run()
      }, "TrimoSegmenter")
    }
  }

  fun client(stream: Boolean): Segmenter = Segmentation.getClient(
    SelfieSegmenterOptions.Builder()
      .setDetectorMode(if (stream) SelfieSegmenterOptions.STREAM_MODE else SelfieSegmenterOptions.SINGLE_IMAGE_MODE)
      .setExecutor(executor)
      .build(),
  )

  fun toLuma(mask: SegmentationMask, into: ByteBuffer): Float {
    val confidences = mask.buffer.order(ByteOrder.nativeOrder()).asFloatBuffer()
    var sum = 0f
    into.clear()
    for (index in 0 until confidences.limit()) {
      val confidence = confidences.get(index)
      sum += confidence
      into.put((confidence * 255f + 0.5f).toInt().coerceIn(0, 255).toByte())
    }
    into.flip()
    return if (confidences.limit() == 0) 0f else sum / confidences.limit()
  }
}

// ByteBufferGlEffect hands frames over bottom row first; ML Kit wants people upright.
@OptIn(UnstableApi::class)
class VerticalFlip : MatrixTransformation {
  private val matrix = Matrix().apply { setScale(1f, -1f) }

  override fun getMatrix(presentationTimeUs: Long) = matrix
}

class MatteResult(val bitmap: Bitmap, val luma: ByteBuffer, val coverage: Float)

@OptIn(UnstableApi::class)
class MatteProcessor(private val segmenter: Segmenter) : ByteBufferGlEffect.Processor<MatteResult> {
  @Volatile var maxCoverage = 0f
    private set

  private val bitmaps = ArrayDeque<Bitmap>()
  private val lumas = ConcurrentLinkedQueue<ByteBuffer>()
  private var size = Size(0, 0)
  private var program: GlProgram? = null
  private var texture = 0
  private var textureSize = Size(0, 0)

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    size = Size(inputWidth, inputHeight)
    bitmaps.forEach(Bitmap::recycle)
    bitmaps.clear()
    lumas.clear()
    return size
  }

  override fun getScaledRegion(presentationTimeUs: Long) = GlRect(size.width, size.height)

  override fun processImage(image: ByteBufferGlEffect.Image, presentationTimeUs: Long): ListenableFuture<MatteResult> {
    val bitmap = bitmaps.pollFirst() ?: Bitmap.createBitmap(image.width, image.height, Bitmap.Config.ARGB_8888)
    image.pixelBuffer.rewind()
    bitmap.copyPixelsFromBuffer(image.pixelBuffer)
    val future = SettableFuture.create<MatteResult>()
    segmenter.process(InputImage.fromBitmap(bitmap, 0))
      .addOnSuccessListener(PersonSegmenter.executor) { mask ->
        val luma = lumas.poll()?.takeIf { it.capacity() == mask.width * mask.height }
          ?: ByteBuffer.allocateDirect(mask.width * mask.height)
        future.set(MatteResult(bitmap, luma, PersonSegmenter.toLuma(mask, luma)))
      }
      .addOnFailureListener(PersonSegmenter.executor) { future.setException(it) }
    return future
  }

  override fun finishProcessingAndBlend(outputFrame: GlTextureInfo, presentationTimeUs: Long, result: MatteResult) {
    val luma = result.luma
    maxCoverage = maxOf(maxCoverage, result.coverage)
    try {
      val glProgram = program ?: createProgram().also { program = it }
      GlUtil.bindTexture(GLES20.GL_TEXTURE_2D, texture, GLES20.GL_LINEAR)
      GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 1)
      val width = result.bitmap.width
      val height = result.bitmap.height
      if (width != textureSize.width || height != textureSize.height) {
        GLES20.glTexImage2D(
          GLES20.GL_TEXTURE_2D, 0, GLES20.GL_LUMINANCE, width, height, 0,
          GLES20.GL_LUMINANCE, GLES20.GL_UNSIGNED_BYTE, null,
        )
        textureSize = Size(width, height)
      }
      GLES20.glTexSubImage2D(
        GLES20.GL_TEXTURE_2D, 0, 0, 0, width, height, GLES20.GL_LUMINANCE, GLES20.GL_UNSIGNED_BYTE, luma,
      )
      GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 4)
      glProgram.use()
      glProgram.setSamplerTexIdUniform("uMask", texture, 0)
      glProgram.bindAttributesAndUniforms()
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      GlUtil.checkGlError()
    } catch (error: GlUtil.GlException) {
      throw VideoFrameProcessingException(error)
    }
    bitmaps.addLast(result.bitmap)
    lumas.add(luma)
  }

  override fun release() {
    bitmaps.forEach(Bitmap::recycle)
    bitmaps.clear()
    try {
      program?.delete()
      if (texture != 0) GlUtil.deleteTexture(texture)
    } catch (error: GlUtil.GlException) {
      throw VideoFrameProcessingException(error)
    }
  }

  private fun createProgram(): GlProgram {
    texture = GlUtil.generateTexture()
    return GlProgram(VERTEX, FRAGMENT).apply {
      setBufferAttribute(
        "aFramePosition",
        GlUtil.getNormalizedCoordinateBounds(),
        GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE,
      )
    }
  }

  private companion object {
    const val VERTEX = """#version 100
attribute vec4 aFramePosition;
varying vec2 vMaskCoord;
void main() {
  gl_Position = aFramePosition;
  vMaskCoord = vec2(aFramePosition.x * 0.5 + 0.5, 0.5 - aFramePosition.y * 0.5);
}
"""

    const val FRAGMENT = """#version 100
precision mediump float;
uniform sampler2D uMask;
varying vec2 vMaskCoord;
void main() {
  gl_FragColor = vec4(vec3(texture2D(uMask, vMaskCoord).r), 1.0);
}
"""
  }
}
