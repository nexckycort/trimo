package expo.modules.trimoengine

import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.opengl.EGL14
import android.opengl.EGLExt
import android.opengl.GLES20
import android.os.SystemClock
import android.util.Log
import android.view.Surface
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.MediaFormatUtil
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.mediacodec.MediaCodecUtil
import androidx.media3.transformer.Codec

@OptIn(UnstableApi::class)
internal object EncoderColorProbe {
  private const val TAG = "EncoderColorProbe"
  private const val TIMEOUT_MS = 2_000L
  private const val POLL_MS = 5L

  private class EncodedFrame(val data: ByteArray, val format: Format)

  fun encode(encoders: Codec.EncoderFactory, format: Format): EncodedColor? {
    val encoder = encoders.createForVideoEncoding(format, null)
    return try {
      drawFrame(encoder.inputSurface, encoder.configurationFormat)
      encoder.signalEndOfInputStream()
      val requested = checkNotNull(format.colorInfo).colorSpace
      awaitFrame(encoder)?.let { frame ->
        decode(frame, frame.format.colorInfo?.colorSpace?.takeIf { it != Format.NO_VALUE } ?: requested)
      }.also { Log.i(TAG, "${encoder.name} asked for color space $requested wrote $it, matrix ${it?.matrixSpace()}") }
    } finally {
      encoder.release()
    }
  }

  private fun drawFrame(output: Surface, format: Format) {
    val display = GlUtil.getDefaultEglDisplay()
    try {
      val context = GlUtil.createEglContext(display)
      val surface = GlUtil.createEglSurface(display, output, C.COLOR_TRANSFER_SDR, true)
      GlUtil.focusEglSurface(display, context, surface, format.width, format.height)
      GLES20.glClearColor(EncodedColor.RED, EncodedColor.GREEN, EncodedColor.BLUE, 1f)
      GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
      EGLExt.eglPresentationTimeANDROID(display, surface, 0)
      check(EGL14.eglSwapBuffers(display, surface)) { "Could not draw the probe frame" }
      GlUtil.destroyEglSurface(display, surface)
      GlUtil.destroyEglContext(display, context)
    } finally {
      GlUtil.terminate(display)
    }
  }

  private fun awaitFrame(encoder: Codec): EncodedFrame? {
    val deadline = SystemClock.elapsedRealtime() + TIMEOUT_MS
    while (!encoder.isEnded && SystemClock.elapsedRealtime() < deadline) {
      val buffer = encoder.outputBuffer
      if (buffer != null) return EncodedFrame(ByteArray(buffer.remaining()).also { buffer.get(it) }, checkNotNull(encoder.outputFormat))
      Thread.sleep(POLL_MS)
    }
    return null
  }

  private fun decode(frame: EncodedFrame, declaredSpace: Int): EncodedColor? {
    val decoders = MediaCodecUtil.getDecoderInfos(checkNotNull(frame.format.sampleMimeType), false, false)
    val decoder = MediaCodec.createByCodecName((decoders.firstOrNull { it.softwareOnly } ?: decoders.first()).name)
    return try {
      val format = MediaFormatUtil.createMediaFormatFromFormat(frame.format)
      format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
      decoder.configure(format, null, null, 0)
      decoder.start()
      queue(decoder, frame.data, 0)
      queue(decoder, ByteArray(0), MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      awaitImage(decoder)?.let { image ->
        val (y, u, v) = image.planes.indices.map { centerSample(image, it) }
        EncodedColor(y, u, v, declaredSpace)
      }
    } finally {
      decoder.release()
    }
  }

  private fun queue(decoder: MediaCodec, data: ByteArray, flags: Int) {
    val index = decoder.dequeueInputBuffer(TIMEOUT_MS * 1000)
    check(index >= 0) { "The probe decoder takes no input" }
    checkNotNull(decoder.getInputBuffer(index)).put(data)
    decoder.queueInputBuffer(index, 0, data.size, 0, flags)
  }

  private fun awaitImage(decoder: MediaCodec): Image? {
    val info = MediaCodec.BufferInfo()
    val deadline = SystemClock.elapsedRealtime() + TIMEOUT_MS
    while (SystemClock.elapsedRealtime() < deadline) {
      val index = decoder.dequeueOutputBuffer(info, POLL_MS * 1000)
      if (index >= 0) return if (info.size > 0) decoder.getOutputImage(index) else null
    }
    return null
  }

  private fun centerSample(image: Image, plane: Int): Int {
    val subsampling = if (plane == 0) 1 else 2
    val samples = image.planes[plane]
    val row = image.height / 2 / subsampling
    val column = image.width / 2 / subsampling
    return samples.buffer.get(row * samples.rowStride + column * samples.pixelStride).toInt() and 0xFF
  }
}
