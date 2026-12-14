package expo.modules.trimotransfer

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

internal data class HttpRequest(
  val method: String,
  val target: String,
  val headers: Map<String, String>,
  val contentLength: Long,
) {
  fun header(name: String) = headers[name.lowercase()]

  companion object {
    fun read(input: BufferedInputStream): HttpRequest {
      val startLine = readLine(input, MAX_HEAD_BYTES) ?: throw HttpParseException(400, "Missing request line")
      val parts = startLine.split(' ')
      if (parts.size != 3 || parts[2] != "HTTP/1.1") throw HttpParseException(400, "Invalid request line")
      val method = parts[0]
      if (method !in METHODS) throw HttpParseException(405, "Method not allowed")
      val headers = linkedMapOf<String, String>()
      var readBytes = startLine.length + 2
      while (true) {
        val line = readLine(input, MAX_HEAD_BYTES - readBytes) ?: throw HttpParseException(400, "Incomplete headers")
        readBytes += line.length + 2
        if (readBytes > MAX_HEAD_BYTES) throw HttpParseException(431, "Request headers too large")
        if (line.isEmpty()) break
        val separator = line.indexOf(':')
        if (separator <= 0) throw HttpParseException(400, "Invalid header")
        val name = line.substring(0, separator).trim().lowercase()
        val value = line.substring(separator + 1).trim()
        if (headers.put(name, value) != null) throw HttpParseException(400, "Duplicate header")
      }
      if (headers.containsKey("transfer-encoding")) throw HttpParseException(400, "Chunked requests are not supported")
      val lengthHeader = headers["content-length"]
      if (method == "POST" || method == "PUT") {
        if (lengthHeader == null) throw HttpParseException(411, "Content-Length is required")
      }
      val length = lengthHeader?.toLongOrNull() ?: if (lengthHeader == null) 0 else -1
      if (length < 0) throw HttpParseException(400, "Invalid Content-Length")
      return HttpRequest(method, parts[1], headers, length)
    }

    private fun readLine(input: InputStream, limit: Int): String? {
      val output = ByteArrayOutputStream()
      while (output.size() <= limit) {
        val byte = input.read()
        if (byte < 0) return if (output.size() == 0) null else throw HttpParseException(400, "Incomplete line")
        if (byte == '\n'.code) {
          val bytes = output.toByteArray()
          if (bytes.isEmpty() || bytes.last() != '\r'.code.toByte()) throw HttpParseException(400, "Expected CRLF")
          return bytes.copyOf(bytes.size - 1).toString(Charsets.US_ASCII)
        }
        output.write(byte)
      }
      throw HttpParseException(431, "Request headers too large")
    }

    private val METHODS = setOf("GET", "POST", "PUT", "OPTIONS")
    private const val MAX_HEAD_BYTES = 16 * 1024
  }
}

internal class HttpParseException(val status: Int, message: String) : IOException(message)

internal object HttpResponse {
  fun writeHead(output: OutputStream, status: Int, headers: Map<String, String>) {
    val reason = REASONS[status] ?: "Error"
    output.write("HTTP/1.1 $status $reason\r\n".toByteArray(Charsets.US_ASCII))
    headers.forEach { (name, value) ->
      output.write("$name: $value\r\n".toByteArray(Charsets.ISO_8859_1))
    }
    output.write("Connection: close\r\n\r\n".toByteArray(Charsets.US_ASCII))
    output.flush()
  }

  fun write(output: OutputStream, status: Int, headers: Map<String, String>, body: ByteArray) {
    val responseHeaders = headers + ("Content-Length" to body.size.toString())
    writeHead(output, status, responseHeaders)
    output.write(body)
    output.flush()
  }

  fun readBody(input: InputStream, output: OutputStream, length: Long, onBytes: (Int) -> Unit = {}) {
    val buffer = ByteArray(COPY_BUFFER)
    var remaining = length
    while (remaining > 0) {
      val count = input.read(buffer, 0, minOf(buffer.size.toLong(), remaining).toInt())
      if (count < 0) throw IOException("Request body ended early")
      output.write(buffer, 0, count)
      onBytes(count)
      remaining -= count
    }
  }

  private val REASONS = mapOf(
    200 to "OK",
    204 to "No Content",
    206 to "Partial Content",
    400 to "Bad Request",
    401 to "Unauthorized",
    403 to "Forbidden",
    404 to "Not Found",
    405 to "Method Not Allowed",
    409 to "Conflict",
    411 to "Length Required",
    413 to "Content Too Large",
    416 to "Range Not Satisfiable",
    429 to "Too Many Requests",
    431 to "Request Header Fields Too Large",
    500 to "Internal Server Error",
    503 to "Service Unavailable",
    504 to "Gateway Timeout",
  )
  private const val COPY_BUFFER = 64 * 1024
}
