package expo.modules.trimoengine

import java.io.File

internal fun canonicalImageMime(declared: String?): String? {
  val type = declared?.substringBefore(';')?.trim()?.lowercase()
  return when {
    type == "image/jpg" -> "image/jpeg"
    type != null && type.startsWith("image/") && '*' !in type && !type.endsWith('/') -> type
    else -> null
  }
}

internal fun mediaMime(declared: String?, image: () -> String?, video: () -> String?): String? {
  val type = declared?.substringBefore(';')?.trim()?.lowercase()
  canonicalImageMime(type)?.let { return it }
  if (type != null && type.startsWith("video/") &&
    '*' !in type && !type.endsWith('/')) return type
  return canonicalImageMime(image()) ?: video()?.takeIf { it.startsWith("video/") }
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
