package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl

private const val MIN_BUFFER_MS = 2_500
private const val MAX_BUFFER_MS = 5_000
private const val PLAYBACK_BUFFER_MS = 250
private const val BACK_BUFFER_MS = 5_000

@OptIn(UnstableApi::class)
internal fun previewLoadControl() = DefaultLoadControl.Builder()
  .setBufferDurationsMs(MIN_BUFFER_MS, MAX_BUFFER_MS, PLAYBACK_BUFFER_MS, PLAYBACK_BUFFER_MS)
  .setBackBuffer(BACK_BUFFER_MS, true)
  .build()
