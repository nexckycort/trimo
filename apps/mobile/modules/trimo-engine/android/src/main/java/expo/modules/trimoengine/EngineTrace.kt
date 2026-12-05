package expo.modules.trimoengine

import android.os.Build
import android.os.Trace
import java.util.concurrent.ConcurrentHashMap

internal object EngineTrace {
  private val open = ConcurrentHashMap.newKeySet<String>()

  fun begin(name: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !Trace.isEnabled() || !open.add(name)) return
    Trace.beginAsyncSection("trimo:$name", name.hashCode())
  }

  fun end(name: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || !open.remove(name)) return
    Trace.endAsyncSection("trimo:$name", name.hashCode())
  }
}
