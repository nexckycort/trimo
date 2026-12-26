package expo.modules.trimoengine

import android.os.SystemClock
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.PlaybackException
import androidx.media3.common.util.UnstableApi

internal const val PREVIEW_TAG = "TrimoPreviewView"

internal fun tracePreview(stage: String, startMs: Long) {
  if (!Log.isLoggable(PREVIEW_TAG, Log.DEBUG)) return
  val nowMs = SystemClock.uptimeMillis()
  Log.d(PREVIEW_TAG, "trace $stage +${nowMs - startMs}ms up $nowMs at ${System.currentTimeMillis()}")
}

@OptIn(UnstableApi::class)
internal fun previewErrorMessage(error: Exception): String {
  val code = (error as? PlaybackException)?.errorCodeName ?: "COMPOSITION"
  val cause = generateSequence<Throwable>(error) { it.cause }.last()
  return "$code: ${cause.message ?: cause}"
}
