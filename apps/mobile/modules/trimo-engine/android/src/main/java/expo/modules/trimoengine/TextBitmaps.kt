package expo.modules.trimoengine

import androidx.annotation.OptIn
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi

@OptIn(UnstableApi::class)
class TextBitmaps<K : Any, T : Any>(
  private val budgetBytes: Long,
  private val textOf: (K) -> EngineText,
  private val bytesOf: (T) -> Long,
  private val render: (EngineText, Size) -> T,
) {
  private class Held<T>(val size: Size, val rendered: T)

  private val held = LinkedHashMap<K, Held<T>>(16, 0.75f, true)

  @get:Synchronized
  var bytes = 0L
    private set

  @Synchronized
  fun of(entry: K, size: Size): T {
    val known = held[entry]
    if (known != null && known.size == size) return known.rendered
    if (known != null) bytes -= bytesOf(known.rendered)
    val text = textOf(entry)
    val rendered = render(text, size)
    held[entry] = Held(size, rendered)
    bytes += bytesOf(rendered)
    release { !textOf(it).overlaps(text) && bytes > budgetBytes }
    return rendered
  }

  @Synchronized
  fun retain(entries: Set<K>) = release { it !in entries }

  private inline fun release(unused: (K) -> Boolean) {
    val entries = held.entries.iterator()
    while (entries.hasNext()) {
      val (entry, old) = entries.next()
      if (!unused(entry)) continue
      bytes -= bytesOf(old.rendered)
      entries.remove()
    }
  }
}

private fun EngineText.overlaps(other: EngineText) = startUs < other.endUs && other.startUs < endUs
