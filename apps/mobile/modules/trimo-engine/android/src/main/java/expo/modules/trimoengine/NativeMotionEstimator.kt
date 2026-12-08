package expo.modules.trimoengine

import java.nio.ByteBuffer

object NativeMotionEstimator {
  init {
    System.loadLibrary("trimo_motion")
  }

  @JvmStatic external fun create(width: Int, height: Int): Long

  @JvmStatic external fun release(handle: Long)

  @JvmStatic external fun estimate(handle: Long, pixels: ByteBuffer, out: DoubleArray): Boolean
}
