package expo.modules.trimotransfer

import java.util.concurrent.TimeUnit

internal data class TransferResponseResult(val status: Int, val body: String)
internal data class TransferRequestTarget(val path: String, val query: String)

internal sealed interface TransferPairResult {
  data object Accepted : TransferPairResult
  data object Locked : TransferPairResult
  data class RejectedWithLock(val notify: Boolean) : TransferPairResult
}

internal sealed interface TransferRegistration {
  data class Download(val uri: String, val contentType: String, val downloadName: String?) : TransferRegistration
  data class Upload(val uri: String, val bytes: Long) : TransferRegistration
}

internal class TransferProgressReporter(
  private val key: String,
  private val direction: String,
  private val total: Long,
  private val onProgress: (TransferProgressEvent) -> Unit,
  initial: Long = 0,
) {
  private var bytes = initial
  private var lastSent = 0L
  private var finished = false

  @Synchronized fun update(amount: Long) {
    bytes += amount
    val now = System.nanoTime()
    if (now - lastSent >= PROGRESS_INTERVAL_NANOS) {
      lastSent = now
      onProgress(TransferProgressEvent(key, direction, bytes, total, false))
    }
  }

  @Synchronized fun finish() {
    if (finished) return
    finished = true
    onProgress(TransferProgressEvent(key, direction, bytes, total, true))
  }

  companion object {
    private const val PROGRESS_INTERVAL_NANOS = 250_000_000L
  }
}

internal class TransferPendingRpc {
  private val monitor = Object()
  private var result: TransferResponseResult? = null

  fun complete(value: TransferResponseResult) = synchronized(monitor) {
    if (result != null) return@synchronized
    result = value
    monitor.notifyAll()
  }

  fun await(timeoutMillis: Long): TransferResponseResult? = synchronized(monitor) {
    val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMillis)
    while (result == null) {
      val remaining = deadline - System.nanoTime()
      if (remaining <= 0) return@synchronized null
      TimeUnit.NANOSECONDS.timedWait(monitor, remaining)
    }
    result
  }
}
