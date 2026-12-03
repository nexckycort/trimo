package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.SpeedParameters
import androidx.media3.common.audio.SpeedProvider
import androidx.media3.common.util.ExperimentalApi
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.EditedMediaItem

@OptIn(UnstableApi::class, ExperimentalApi::class)
object ClipSpeed {
  fun apply(item: EditedMediaItem, speed: Float, fps: Int): EditedMediaItem {
    if (speed == 1f) return item
    return item.buildUpon()
      .setSpeed(SpeedParameters(ConstantSpeed(speed), true))
      .setFrameRate(fps)
      .build()
  }
}

@OptIn(UnstableApi::class)
private class ConstantSpeed(private val speed: Float) : SpeedProvider {
  override fun getSpeed(timeUs: Long): Float = speed

  override fun getNextSpeedChangeTimeUs(timeUs: Long): Long = C.TIME_UNSET
}
