package expo.modules.trimoengine

internal fun matchesProxyTimestamps(original: List<Long>, proxy: List<Long>): Boolean {
  if (original.isEmpty() || proxy.isEmpty()) return false
  var index = 0
  return proxy.all { time ->
    while (index < original.size && original[index] < time - 1_000L) index++
    if (index == original.size || original[index] > time + 1_000L) return@all false
    index++
    true
  }
}
