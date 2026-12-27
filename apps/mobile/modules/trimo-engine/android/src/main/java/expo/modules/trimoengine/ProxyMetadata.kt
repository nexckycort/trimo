package expo.modules.trimoengine

import java.io.File

internal class ProxyMetadata(private val dir: File) {
  fun remember(file: File, durationUs: Long) {
    if (file.parentFile != dir || file.extension != "mp4" || !validId.matches(file.nameWithoutExtension)) return
    runCatching { metadata(file).writeText("${file.length()}:${file.lastModified()}:$durationUs") }
  }

  fun cached(id: String, durationUs: Long): File? {
    if (!validId.matches(id)) return null
    val file = File(dir, "$id.mp4")
    val size = file.length()
    if (size == 0L) return null
    val record = runCatching { metadata(file).readText() }.getOrNull() ?: return null
    val actual = record.substringAfterLast(':').toLongOrNull() ?: return null
    if (actual <= 0 || kotlin.math.abs(actual - durationUs) > 50_000L) return null
    return file.takeIf { record == "$size:${file.lastModified()}:$actual" }
  }

  private fun metadata(file: File) = File(dir, "${file.nameWithoutExtension}.probe")

  private companion object {
    val validId = Regex("[A-Za-z0-9_-]+")
  }
}
