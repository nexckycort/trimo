package expo.modules.trimotransfer

import java.io.InputStream
import java.io.OutputStream

internal interface TransferFiles {
  fun openInput(uri: String): InputStream
  fun length(uri: String): Long
  fun openAppend(uri: String): AppendTarget
}

internal data class AppendTarget(
  val output: OutputStream,
  val currentLength: Long,
  val sync: () -> Unit,
)
