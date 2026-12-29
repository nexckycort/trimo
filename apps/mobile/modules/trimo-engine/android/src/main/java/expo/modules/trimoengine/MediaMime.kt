package expo.modules.trimoengine

import java.io.File

internal fun mediaMime(declared: String?, image: () -> String?, video: () -> String?): String? {
  val type = declared?.substringBefore(';')?.trim()?.lowercase()
  if (type != null && (type.startsWith("video/") || type.startsWith("image/")) &&
    '*' !in type && !type.endsWith('/')) return type
  return image()?.takeIf { it.startsWith("image/") } ?: video()?.takeIf { it.startsWith("video/") }
}

internal fun <T> withMediaCopies(import: (MutableList<File>) -> T): T {
  val copies = mutableListOf<File>()
  try {
    return import(copies)
  } catch (failure: Exception) {
    copies.forEach { file -> runCatching { file.delete() } }
    throw failure
  }
}
