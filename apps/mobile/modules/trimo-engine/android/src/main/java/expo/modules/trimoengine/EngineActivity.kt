package expo.modules.trimoengine

object EngineActivity {
  internal val proxyWindow = ProxyWindow()

  @Volatile
  var previewPlaying = false

  @Volatile
  var exporting = false
}
