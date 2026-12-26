package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.container.Mp4LocationData
import androidx.media3.container.Mp4TimestampData
import androidx.media3.transformer.InAppMp4Muxer

@OptIn(UnstableApi::class)
fun exportMuxerFactory() = InAppMp4Muxer.Factory { entries ->
  entries.removeAll { it is Mp4TimestampData || it is Mp4LocationData }
  val now = Mp4TimestampData.unixTimeToMp4TimeSeconds(System.currentTimeMillis())
  entries.add(Mp4TimestampData(now, now))
}
