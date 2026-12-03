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
import androidx.annotation.OptIn
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.ArrayDeque
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

@OptIn(UnstableApi::class)
class MatteLayer(private val cutout: EngineCutout) {
  private val source = MatteSource.open(cutout)
  val texture = GlUtil.generateTexture()
  val step = FloatArray(2)
  private var shown: MatteFrame? = null
  private var shownUs = Long.MIN_VALUE
  private var width = 0
  private var height = 0

  init {
    GlUtil.bindTexture(GLES20.GL_TEXTURE_2D, texture, GLES20.GL_LINEAR)
    val opaque = ByteBuffer.allocateDirect(1).put(0, 0xff.toByte())
    upload(1, 1, opaque)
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

  private companion object {
    const val MAX_BLUR_TEXELS = 3f
  }
}

class MatteFrame(val width: Int, val height: Int, val luma: ByteBuffer, var timeUs: Long = 0)

interface MatteSource {
  fun frameAt(timeUs: Long): MatteFrame?

  fun release()

  companion object {
    fun open(cutout: EngineCutout): MatteSource =
      if (cutout.isImage) MatteStill(cutout.uri) else MatteVideo(cutout.uri)
  }
}

private class MatteStill(uri: String) : MatteSource {
  private val frame = BitmapFactory.decodeFile(MediaSize.fileOf(uri).path).let { bitmap ->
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
private class MatteVideo(uri: String) : MatteSource {
  private val extractor = MediaExtractor().apply { setDataSource(MediaSize.fileOf(uri).path) }
  private val track = (0 until extractor.trackCount).first {
    extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
  }
  private val format = extractor.getTrackFormat(track)
  private val codec = decoderFor(format)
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
  private val worker = Thread({ decodeLoop() }, "TrimoMatte")

  init {
    extractor.selectTrack(track)
    format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
    codec.configure(format, null, null, 0)
    codec.start()
    worker.start()
  }

  override fun frameAt(timeUs: Long): MatteFrame? = lock.withLock {
    wantedUs = timeUs
    val behindUs = current?.timeUs ?: anchorUs
    val reachable = timeUs >= behindUs - FRAME_SLACK_US && timeUs <= behindUs + JUMP_US
    if (!reachable && ready.none { it.timeUs <= timeUs }) restartAt(timeUs)
    val deadline = System.nanoTime() + WAIT_NS
    while (!released) {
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
    codec.stop()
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
      if (!inputDone) inputDone = queueInput()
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

  private fun queueInput(): Boolean {
    val index = codec.dequeueInputBuffer(TIMEOUT_US)
    if (index < 0) return false
    val buffer = codec.getInputBuffer(index) ?: return false
    val size = extractor.readSampleData(buffer, 0)
    if (size < 0) {
      codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      return true
    }
    codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
    extractor.advance()
    return false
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

  private companion object {
    const val CAPACITY = 4
    const val TIMEOUT_US = 10_000L
    const val WAIT_NS = 1_000_000_000L
    const val JUMP_US = 1_000_000L
    const val FRAME_SLACK_US = 34_000L

    // The platform software decoder is plenty for a 360 px matte and keeps the hardware decoders for the video itself.
    fun decoderFor(format: MediaFormat): MediaCodec {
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
