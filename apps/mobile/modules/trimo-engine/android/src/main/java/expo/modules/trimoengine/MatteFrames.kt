package expo.modules.trimoengine

import android.graphics.BitmapFactory
import android.opengl.GLES20
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.Build
import android.os.Process
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.ArrayDeque
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

@OptIn(UnstableApi::class)
class MatteLayer private constructor(private val cutout: EngineCutout, private val source: MatteSource) {
  val texture = GlUtil.generateTexture()
  val step = FloatArray(2)
  private var shown: MatteFrame? = null
  private var shownUs = Long.MIN_VALUE
  private var width = 0
  private var height = 0

  init {
    try {
      GlUtil.bindTexture(GLES20.GL_TEXTURE_2D, texture, GLES20.GL_LINEAR)
      val opaque = ByteBuffer.allocateDirect(1).put(0, 0xff.toByte())
      upload(1, 1, opaque)
    } catch (error: Exception) {
      GlUtil.deleteTexture(texture)
      throw error
    }
  }

  fun update(presentationTimeUs: Long): Boolean {
    val frame = source.frameAt(presentationTimeUs + cutout.shiftUs) ?: return false
    if (frame === shown && frame.timeUs == shownUs) return false
    shown = frame
    shownUs = frame.timeUs
    GlUtil.bindTexture(GLES20.GL_TEXTURE_2D, texture, GLES20.GL_LINEAR)
    upload(frame.width, frame.height, frame.luma)
    val radius = cutout.feather * MAX_BLUR_TEXELS
    step[0] = radius / frame.width
    step[1] = radius / frame.height
    return true
  }

  fun release() {
    source.release()
    GlUtil.deleteTexture(texture)
  }

  private fun upload(frameWidth: Int, frameHeight: Int, luma: ByteBuffer) {
    GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 1)
    if (frameWidth == width && frameHeight == height) {
      GLES20.glTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, 0, width, height, GLES20.GL_LUMINANCE, GLES20.GL_UNSIGNED_BYTE, luma)
    } else {
      width = frameWidth
      height = frameHeight
      GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_LUMINANCE, width, height, 0, GLES20.GL_LUMINANCE, GLES20.GL_UNSIGNED_BYTE, luma)
    }
    GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 4)
    GlUtil.checkGlError()
  }

  companion object {
    private const val MAX_BLUR_TEXELS = 3f

    fun open(cutout: EngineCutout): MatteLayer? {
      val source = runCatching { MatteSource.open(cutout) }
        .onFailure { Log.w(TAG, "Cannot open the matte ${cutout.uri}", it) }
        .getOrNull() ?: return null
      return try {
        MatteLayer(cutout, source)
      } catch (error: Exception) {
        source.release()
        throw error
      }
    }
  }
}

private const val TAG = "TrimoMatte"

class MatteFrame(val width: Int, val height: Int, val luma: ByteBuffer, var timeUs: Long = 0)

interface MatteSource {
  fun frameAt(timeUs: Long): MatteFrame?

  fun release()

  companion object {
    fun open(cutout: EngineCutout): MatteSource =
      if (cutout.isImage) MatteStill(cutout.uri) else MatteVideo.open(cutout.uri, cutout.realtime)
  }
}

private class MatteStill(uri: String) : MatteSource {
  private val frame = requireNotNull(BitmapFactory.decodeFile(MediaSize.fileOf(uri).path)) { "Cannot decode $uri" }.let { bitmap ->
    val pixels = IntArray(bitmap.width * bitmap.height)
    bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
    val luma = ByteBuffer.allocateDirect(pixels.size)
    pixels.forEach { luma.put((it shr 8 and 0xff).toByte()) }
    luma.flip()
    MatteFrame(bitmap.width, bitmap.height, luma).also { bitmap.recycle() }
  }

  override fun frameAt(timeUs: Long) = frame

  override fun release() {}
}

// Decodes ahead on its own thread so the GL thread only waits after a seek.
private class MatteVideo private constructor(
  private val extractor: MediaExtractor,
  private val codec: MediaCodec,
  private val realtime: Boolean,
) : MatteSource {
  private val lock = ReentrantLock()
  private val changed = lock.newCondition()
  private val ready = ArrayDeque<MatteFrame>(CAPACITY)
  private val free = ArrayDeque<MatteFrame>(CAPACITY)
  private var current: MatteFrame? = null
  private var row = ByteArray(0)
  private var wantedUs = 0L
  private var anchorUs = 0L
  private var seekUs: Long? = 0L
  private var ended = false
  private var released = false
  private var failed = false
  private val worker = Thread({ decodeLoop() }, "TrimoMatte")

  init {
    worker.start()
  }

  override fun frameAt(timeUs: Long): MatteFrame? = lock.withLock {
    if (failed) return null
    wantedUs = timeUs
    val behindUs = current?.timeUs ?: anchorUs
    val reachable = timeUs >= behindUs - FRAME_SLACK_US && timeUs <= behindUs + JUMP_US
    if (!reachable && ready.none { it.timeUs <= timeUs }) restartAt(timeUs)
    val playing = realtime && reachable && current != null
    val deadline = System.nanoTime() + if (playing) FRAME_WAIT_NS else WAIT_NS
    while (!released && !failed) {
      while (ready.isNotEmpty() && ready.first().timeUs <= timeUs) {
        current?.let(free::add)
        current = ready.removeFirst()
      }
      if (current == null && seekUs == null) current = ready.pollFirst()
      val latest = current
      val settled = latest != null && seekUs == null &&
        (ready.isNotEmpty() || ended || latest.timeUs >= timeUs)
      if (settled || System.nanoTime() >= deadline) break
      changed.signalAll()
      changed.awaitNanos(deadline - System.nanoTime())
    }
    changed.signalAll()
    current
  }

  override fun release() {
    lock.withLock {
      released = true
      changed.signalAll()
    }
    worker.join()
    runCatching { codec.stop() }
    codec.release()
    extractor.release()
  }

  private fun restartAt(timeUs: Long) {
    free.addAll(ready)
    ready.clear()
    current?.let(free::add)
    current = null
    anchorUs = timeUs
    seekUs = timeUs
    ended = false
    changed.signalAll()
  }

  private fun decodeLoop() {
    Process.setThreadPriority(Process.THREAD_PRIORITY_DISPLAY)
    try {
      decode()
    } catch (error: Exception) {
      Log.w(TAG, "Matte decoding failed", error)
      lock.withLock {
        failed = true
        changed.signalAll()
      }
    }
  }

  private fun decode() {
    val info = MediaCodec.BufferInfo()
    var inputDone = false
    while (true) {
      val seekTo = lock.withLock {
        while (!released && seekUs == null && (ended || isFull())) changed.await()
        if (released) return
        seekUs.also { seekUs = null }
      }
      if (seekTo != null) {
        extractor.seekTo(seekTo, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        codec.flush()
        inputDone = false
      }
      if (!inputDone) inputDone = queueInputs()
      val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
      if (index < 0) continue
      val endOfStream = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
      val image = if (info.size > 0) codec.getOutputImage(index) else null
      lock.withLock {
        if (seekUs == null && image != null) {
          ready.addLast(copyLuma(image, info.presentationTimeUs))
        }
        if (endOfStream) ended = true
        changed.signalAll()
      }
      image?.close()
      codec.releaseOutputBuffer(index, false)
    }
  }

  private fun isFull(): Boolean {
    if (ready.size < CAPACITY) return false
    val superseded = ready.size >= 2 && ready.elementAt(1).timeUs <= wantedUs
    if (superseded) free.add(ready.removeFirst())
    return !superseded
  }

  private fun queueInputs(): Boolean {
    while (true) {
      val index = codec.dequeueInputBuffer(0)
      if (index < 0) return false
      val buffer = codec.getInputBuffer(index) ?: return false
      val size = extractor.readSampleData(buffer, 0)
      if (size < 0) {
        codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
        return true
      }
      codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
      extractor.advance()
    }
  }

  private fun copyLuma(image: android.media.Image, timeUs: Long): MatteFrame {
    val crop = image.cropRect
    val plane = image.planes[0]
    val reused = free.pollFirst()?.takeIf { it.width == crop.width() && it.height == crop.height() }
    val frame = reused ?: MatteFrame(
      crop.width(),
      crop.height(),
      ByteBuffer.allocateDirect(crop.width() * crop.height()).order(ByteOrder.nativeOrder()),
    )
    val source = plane.buffer
    if (row.size != crop.width()) row = ByteArray(crop.width())
    frame.luma.clear()
    for (y in 0 until crop.height()) {
      source.position((crop.top + y) * plane.rowStride + crop.left * plane.pixelStride)
      if (plane.pixelStride == 1) {
        source.get(row)
      } else {
        for (x in row.indices) row[x] = source.get(source.position() + x * plane.pixelStride)
      }
      frame.luma.put(row)
    }
    frame.luma.flip()
    frame.timeUs = timeUs
    return frame
  }

  companion object {
    private const val CAPACITY = 4
    private const val TIMEOUT_US = 10_000L
    private const val WAIT_NS = 1_000_000_000L
    private const val FRAME_WAIT_NS = 16_000_000L
    private const val JUMP_US = 1_000_000L
    private const val FRAME_SLACK_US = 34_000L

    fun open(uri: String, realtime: Boolean): MatteVideo {
      val extractor = MediaExtractor()
      try {
        extractor.setDataSource(MediaSize.fileOf(uri).path)
        val track = (0 until extractor.trackCount).first {
          extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
        }
        val format = extractor.getTrackFormat(track)
        extractor.selectTrack(track)
        format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
        val codec = decoderFor(format)
        try {
          codec.configure(format, null, null, 0)
          codec.start()
        } catch (error: Exception) {
          codec.release()
          throw error
        }
        return MatteVideo(extractor, codec, realtime)
      } catch (error: Exception) {
        extractor.release()
        throw error
      }
    }

    // The platform software decoder is plenty for a 360 px matte and keeps the hardware decoders for the video itself.
    private fun decoderFor(format: MediaFormat): MediaCodec {
      val mime = requireNotNull(format.getString(MediaFormat.KEY_MIME))
      val software = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.firstOrNull { info ->
        !info.isEncoder && info.supportedTypes.any { it.equals(mime, ignoreCase = true) } && info.isSoftware()
      }
      return software?.let { MediaCodec.createByCodecName(it.name) } ?: MediaCodec.createDecoderByType(mime)
    }

    private fun MediaCodecInfo.isSoftware() =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) isSoftwareOnly
      else name.startsWith("OMX.google.") || name.startsWith("c2.android.")
  }
}
