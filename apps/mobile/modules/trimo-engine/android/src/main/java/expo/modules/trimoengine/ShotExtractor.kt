package expo.modules.trimoengine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Rect
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

class VideoShot : Record {
  @Field val timeUs: Double = 0.0
  @Field val left: Double = 0.0
  @Field val top: Double = 0.0
  @Field val right: Double = 0.0
  @Field val bottom: Double = 0.0
  @Field val maxSize: Int = 0
  @Field val outputUri: String = ""

  val cropWidth get() = (1 - left - right).toFloat()
  val cropHeight get() = (1 - top - bottom).toFloat()
  val output: File get() = MediaSize.fileOf(outputUri)

  @OptIn(UnstableApi::class)
  fun sizeIn(whole: Size): Size {
    val width = whole.width * cropWidth
    val height = whole.height * cropHeight
    val factor = (maxSize / max(width, height)).coerceAtMost(1f)
    return Size((width * factor).roundToInt().coerceAtLeast(1), (height * factor).roundToInt().coerceAtLeast(1))
  }
}

// Decodes each stretch once and in order: a retriever starts a decoder over for every frame it is asked for.
class ShotExtractor(private val context: Context, private val thumbnails: ThumbnailGenerator) {
  fun extract(uri: String, shots: List<VideoShot>) {
    val missing = shots.filter { it.output.length() == 0L }.sortedBy { it.timeUs }
    if (missing.isEmpty()) return
    val source = Uri.parse(uri)
    missing.forEach { it.output.parentFile?.mkdirs() }
    if (!thumbnails.isImage(source)) {
      runCatching { decode(source, missing) }
        .onFailure { Log.w(TAG, "Falling back to single frames", it) }
    }
    missing.filter { it.output.length() == 0L }.forEach { still(uri, it) }
  }

  private fun still(uri: String, shot: VideoShot) {
    val whole = thumbnails.bitmap(uri, shot.timeUs.toLong(), (shot.maxSize / minOf(shot.cropWidth, shot.cropHeight)).roundToInt())
    val crop = Rect(
      (whole.width * shot.left).roundToInt(),
      (whole.height * shot.top).roundToInt(),
      (whole.width * (1 - shot.right)).roundToInt(),
      (whole.height * (1 - shot.bottom)).roundToInt(),
    )
    val framed = Bitmap.createBitmap(whole, crop.left, crop.top, crop.width().coerceAtLeast(1), crop.height().coerceAtLeast(1))
    if (framed !== whole) whole.recycle()
    thumbnails.writeJpeg(framed, shot.output)
  }

  @OptIn(UnstableApi::class)
  private fun decode(source: Uri, shots: List<VideoShot>) {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(context, source, null)
      val track = (0 until extractor.trackCount).first {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      }
      extractor.selectTrack(track)
      val format = decodable(extractor.getTrackFormat(track))
      val fastest = decodable(extractor.getTrackFormat(track)).apply {
        setInteger(MediaFormat.KEY_OPERATING_RATE, Short.MAX_VALUE.toInt())
      }
      val stored = extractor.getTrackFormat(track)
      val rotation = if (stored.containsKey(MediaFormat.KEY_ROTATION)) Math.floorMod(stored.getInteger(MediaFormat.KEY_ROTATION), 360) else 0
      val width = stored.getInteger(MediaFormat.KEY_WIDTH)
      val height = stored.getInteger(MediaFormat.KEY_HEIGHT)
      val upright = if (rotation % 180 == 0) Size(width, height) else Size(height, width)
      ShotSurface(upright, rotation, shots).use { frames ->
        val codec = VideoDecoders.open(fastest, format, frames.surface)
        try {
          Stretch(extractor, codec, frames, shots).run()
        } finally {
          runCatching { codec.stop() }
          codec.release()
        }
      }
    } finally {
      extractor.release()
    }
  }

  private fun decodable(format: MediaFormat) = format.apply {
    setInteger(MediaFormat.KEY_ROTATION, 0)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      setInteger(MediaFormat.KEY_COLOR_TRANSFER_REQUEST, MediaFormat.COLOR_TRANSFER_SDR_VIDEO)
    }
  }

  private inner class Stretch(
    private val extractor: MediaExtractor,
    private val codec: MediaCodec,
    private val frames: ShotSurface,
    private val shots: List<VideoShot>,
  ) {
    private val info = MediaCodec.BufferInfo()
    private var fed = false
    private var latched = false
    private var next = 0

    fun run() {
      extractor.seekTo(shots.first().timeUs.toLong(), MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      var movedMs = SystemClock.uptimeMillis()
      while (next < shots.size) {
        feed()
        val index = codec.dequeueOutputBuffer(info, TIMEOUT_US)
        if (index < 0) {
          check(SystemClock.uptimeMillis() - movedMs < STALL_MS) { "The decoder stalled" }
          continue
        }
        movedMs = SystemClock.uptimeMillis()
        val ended = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
        val timeUs = info.presentationTimeUs
        val wanted = info.size > 0 && isReached(timeUs)
        codec.releaseOutputBuffer(index, wanted)
        if (wanted) {
          frames.latch()
          latched = true
          while (next < shots.size && isReached(timeUs)) write()
          if (!ended && next < shots.size && shots[next].timeUs > timeUs + JUMP_US) jump()
        }
        if (ended) {
          check(latched) { "The video has no frames" }
          while (next < shots.size) write()
        }
      }
    }

    private fun isReached(timeUs: Long) = timeUs >= shots[next].timeUs - FRAME_SLACK_US

    private fun write() {
      thumbnails.writeJpeg(frames.draw(shots[next]), shots[next].output)
      next++
    }

    private fun jump() {
      codec.flush()
      extractor.seekTo(shots[next].timeUs.toLong(), MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      fed = false
    }

    private fun feed() {
      while (!fed) {
        val index = codec.dequeueInputBuffer(0)
        if (index < 0) return
        val buffer = codec.getInputBuffer(index) ?: return
        val size = extractor.readSampleData(buffer, 0)
        if (size < 0) {
          codec.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
          fed = true
          return
        }
        codec.queueInputBuffer(index, 0, size, extractor.sampleTime, 0)
        extractor.advance()
      }
    }
  }

  private companion object {
    const val TAG = "TrimoShots"
    const val TIMEOUT_US = 5_000L
    const val STALL_MS = 4_000L
    const val FRAME_SLACK_US = 17_000L
    const val JUMP_US = 700_000L
  }
}
