package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl

private const val MIN_BUFFER_MS = 2_500
private const val MAX_BUFFER_MS = 5_000
private const val START_BUFFER_MS = 50
private const val REBUFFER_MS = 250
private const val BACK_BUFFER_MS = 5_000

@OptIn(UnstableApi::class)
internal fun previewLoadControl(layered: Boolean) = DefaultLoadControl.Builder()
  .setBufferDurationsMs(
    if (layered) 1_000 else MIN_BUFFER_MS,
    if (layered) 2_000 else MAX_BUFFER_MS,
    if (layered) START_BUFFER_MS else REBUFFER_MS,
    REBUFFER_MS,
  )
  .setBackBuffer(BACK_BUFFER_MS, true)
  .build()
