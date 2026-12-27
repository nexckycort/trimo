package expo.modules.trimoengine

import java.util.concurrent.Executor

internal class PendingBuild<K : Any, V>(
  private val executor: Executor,
  private val deliver: (Runnable) -> Unit,
  private val build: (K) -> V,
) {
  private var key: K? = null
  private var result: Result<V>? = null
  private var receiver: ((Result<V>) -> Unit)? = null
  @Volatile private var generation = 0

  fun start(next: K) {
    if (next == key) return
    key = next
    result = null
    receiver = null
    val started = ++generation
    executor.execute {
      if (started != generation) return@execute
      val built = try {
        Result.success(build(next))
      } catch (e: Exception) {
        Result.failure(e)
      }
      deliver(Runnable { if (started == generation) finish(built) })
    }
  }

  fun take(next: K, then: (Result<V>) -> Unit) {
    start(next)
    val ready = result
    if (ready == null) {
      receiver = then
      return
    }
    clear()
    then(ready)
  }

  fun clear() {
    key = null
    result = null
    receiver = null
    generation++
  }

  private fun finish(built: Result<V>) {
    val then = receiver
    if (then == null) {
      result = built
      return
    }
    clear()
    then(built)
  }
}
