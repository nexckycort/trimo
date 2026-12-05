package androidx.media3.transformer

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi

@OptIn(UnstableApi::class)
object PreviewPlayers {
  // In Media3's package: the builder's switch for video prewarming is package-private.
  fun builder(context: Context): CompositionPlayer.Builder =
    CompositionPlayer.Builder(context).setVideoPrewarmingEnabled(false)
}
