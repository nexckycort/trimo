package expo.modules.trimoengine

private const val MAX_CAUSES = 6
private const val MAX_FRAMES = 6
private val PRIVATE_LOCATION = Regex("""(?:content|file)://\S+|/(?:storage|sdcard|data)/[^:\n]*""")

fun Throwable.withCauses(): String {
  val causes = generateSequence(this) { it.cause }.take(MAX_CAUSES).toList()
  val messages = causes.map { it.message ?: it.javaClass.simpleName }.distinct()
  val origin = causes.last()
  val frames = origin.stackTrace.take(MAX_FRAMES).joinToString(" < ") { "${it.className}.${it.methodName}:${it.lineNumber}" }
  return "${messages.joinToString(" → Caused by: ")} → Thrown at: ${origin.javaClass.name} $frames"
    .replace(PRIVATE_LOCATION, "<file>")
}
