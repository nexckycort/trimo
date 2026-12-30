package androidx.media3.transformer

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.Clock
import androidx.media3.common.util.UnstableApi
import expo.modules.trimoengine.canonicalImageMime

@OptIn(UnstableApi::class)
internal fun exportAssetLoaders(context: Context): AssetLoader.Factory {
  val delegate = DefaultAssetLoaderFactory(context, DefaultDecoderFactory.Builder(context).setEnableDecoderFallback(true).build(), Clock.DEFAULT, null)
  return AssetLoader.Factory { item, looper, listener, settings ->
    val media = item.mediaItem
    val local = media.localConfiguration
    val mime = if (local != null && local.imageDurationMs != C.TIME_UNSET) {
      canonicalImageMime(TransformerUtil.getImageMimeType(context, media))
    } else null
    // Media3's setMediaItem is package-private. Keep the original URI, timing and effects.
    val resolved = if (mime == null) item else
      item.buildUpon().setMediaItem(media.buildUpon().setMimeType(mime).build()).build()
    delegate.createAssetLoader(resolved, looper, listener, settings)
  }
}
