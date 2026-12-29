package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.container.Mp4LocationData
import androidx.media3.container.Mp4TimestampData
import androidx.media3.muxer.BufferInfo
import androidx.media3.muxer.Muxer
import androidx.media3.transformer.InAppMp4Muxer
import java.nio.ByteBuffer

@OptIn(UnstableApi::class)
class ExportMuxerFactory(private val onSample: () -> Unit) : Muxer.Factory {
  private val mp4 = InAppMp4Muxer.Factory { entries ->
    entries.removeAll { it is Mp4TimestampData || it is Mp4LocationData }
    val now = Mp4TimestampData.unixTimeToMp4TimeSeconds(System.currentTimeMillis())
    entries.add(Mp4TimestampData(now, now))
  }

  override fun create(path: String): Muxer {
    val muxer = mp4.create(path)
    return object : Muxer by muxer {
      override fun writeSampleData(trackId: Int, byteBuffer: ByteBuffer, bufferInfo: BufferInfo) {
        onSample()
        muxer.writeSampleData(trackId, byteBuffer, bufferInfo)
      }
    }
  }

  override fun getSupportedSampleMimeTypes(trackType: Int) = mp4.getSupportedSampleMimeTypes(trackType)

  override fun supportsWritingNegativeTimestampsInEditList() = mp4.supportsWritingNegativeTimestampsInEditList()
}
