package expo.modules.trimoengine

internal fun mediaMime(declared: String?, image: () -> String?, video: () -> String?): String? {
  if (declared != null && declared != "application/octet-stream" && '*' !in declared) return declared
  return image()?.takeIf { it.startsWith("image/") } ?: video()?.takeIf { it.startsWith("video/") }
}
