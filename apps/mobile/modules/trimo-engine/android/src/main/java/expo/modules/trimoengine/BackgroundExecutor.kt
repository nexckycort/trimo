package expo.modules.trimoengine

import android.os.Process
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

internal fun backgroundExecutor(name: String): ExecutorService = Executors.newSingleThreadExecutor { task ->
  Thread({
    Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
    task.run()
  }, name)
}
