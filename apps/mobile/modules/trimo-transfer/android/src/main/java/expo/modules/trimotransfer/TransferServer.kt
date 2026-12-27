package expo.modules.trimotransfer

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.SynchronousQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

internal data class TransferConfig(
  val host: String,
  val token: String,
  val secret: String,
  val attempts: Int,
  val page: String,
  val originPatterns: List<String>,
  val readTimeoutMillis: Int = 30_000,
  val rpcTimeoutMillis: Long = 30_000,
)

internal data class TransferRequestEvent(val id: String, val name: String, val body: String)
internal data class TransferProgressEvent(val key: String, val direction: String, val bytes: Long, val total: Long, val done: Boolean)

internal class TransferServer(
  private val config: TransferConfig,
  private val files: TransferFiles,
  private val onRequest: (TransferRequestEvent) -> Unit,
  private val onProgress: (TransferProgressEvent) -> Unit,
  private val onLocked: () -> Unit,
) {
  private val registrations = ConcurrentHashMap<String, TransferRegistration>()
  private val connections = ConcurrentHashMap.newKeySet<Socket>()
  private val pending = ConcurrentHashMap<String, TransferPendingRpc>()
  private val pairingLock = Any()
  private var failedAttempts = 0
  private val lockNotified = AtomicBoolean()
  private val executor = ThreadPoolExecutor(8, 8, 0, TimeUnit.MILLISECONDS, SynchronousQueue())
  @Volatile private var listener: ServerSocket? = null
  @Volatile private var accepting = false

  fun start(): Pair<String, Int> {
    val socket = ServerSocket(0, 8, InetAddress.getByName("0.0.0.0"))
    listener = socket
    accepting = true
    thread(name = "TrimoTransferAccept", isDaemon = true) { accept(socket) }
    return config.host to socket.localPort
  }

  fun serveFile(key: String, uri: String, contentType: String, downloadName: String?) {
    registrations[key] = TransferRegistration.Download(uri, contentType, downloadName)
  }

  fun acceptFile(key: String, uri: String, bytes: Long) {
    require(bytes >= 0)
    registrations[key] = TransferRegistration.Upload(uri, bytes)
  }

  fun removeFiles(prefix: String) {
    registrations.keys.filter { it.startsWith(prefix) }.forEach(registrations::remove)
  }

  fun respond(id: String, status: Int, body: String) {
    val request = pending[id] ?: return
    request.complete(TransferResponseResult(status.coerceIn(200, 599), body))
  }

  fun stop() {
    accepting = false
    listener?.close()
    listener = null
    connections.toList().forEach { it.closeQuietly() }
    pending.values.forEach { it.complete(TransferResponseResult(503, "{\"error\":\"stopped\"}")) }
    pending.clear()
    registrations.clear()
    executor.shutdownNow()
  }

  private fun accept(serverSocket: ServerSocket) {
    while (accepting) {
      val socket = try {
        serverSocket.accept()
      } catch (_: IOException) {
        return
      }
      socket.soTimeout = config.readTimeoutMillis
      connections.add(socket)
      try {
        executor.execute { serveConnection(socket) }
      } catch (_: java.util.concurrent.RejectedExecutionException) {
        respondDirect(socket, 503, "{\"error\":\"busy\"}")
        connections.remove(socket)
        socket.closeQuietly()
      }
    }
  }

  private fun serveConnection(socket: Socket) {
    try {
      val input = BufferedInputStream(socket.getInputStream())
      val output = BufferedOutputStream(socket.getOutputStream())
      val request = try {
        HttpRequest.read(input)
      } catch (error: HttpParseException) {
        send(output, error.status, "text/plain; charset=utf-8", error.message ?: "Bad request", null)
        return
      }
      handle(socket, input, output, request)
    } catch (_: Exception) {
      Unit
    } finally {
      connections.remove(socket)
      socket.closeQuietly()
    }
  }

  private fun handle(socket: Socket, input: BufferedInputStream, output: BufferedOutputStream, request: HttpRequest) {
    val origin = request.header("origin")
    val target = splitTarget(request.target)
    if (!validHost(request.header("host"))) return send(output, 403, "application/json", "{\"error\":\"host\"}", origin)
    if (request.method == "OPTIONS") {
      return send(output, 204, "", "", origin, mapOf(
        "Access-Control-Allow-Methods" to "GET, POST, PUT, OPTIONS",
        "Access-Control-Allow-Headers" to "authorization, content-type, range",
        "Access-Control-Max-Age" to "600",
        "Access-Control-Allow-Private-Network" to "true",
      ))
    }
    if (target.path == "/" && request.method == "GET") return send(output, 200, "text/html; charset=utf-8", config.page, origin)
    if (target.path == "/v1/pair" && request.method == "POST") return pair(input, output, request, origin)
    if (!target.path.startsWith("/v1/")) return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    if (!authorized(request, target.query)) return send(output, 401, "application/json", "{\"error\":\"auth\"}", origin)
    if (target.path.startsWith("/v1/rpc/") && request.method == "POST") return rpc(input, output, request, target.path, origin)
    if (target.path.startsWith("/v1/files/") && request.method == "GET") return download(output, request, target.path, origin)
    if (target.path.startsWith("/v1/files/") && request.method == "PUT") return upload(socket, input, output, request, target, origin)
    send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
  }

  private fun pair(input: BufferedInputStream, output: BufferedOutputStream, request: HttpRequest, origin: String?) {
    val serverOrigin = "http://${config.host}:${listener?.localPort ?: 0}"
    if (origin != null && !allowedOrigin(origin) && origin != serverOrigin) {
      return send(output, 403, "application/json", "{\"error\":\"origin\"}", origin)
    }
    if (synchronized(pairingLock) { failedAttempts >= config.attempts }) {
      return send(output, 429, "application/json", "{\"error\":\"locked\"}", origin)
    }
    if (request.contentLength > PAIR_BODY_LIMIT) return send(output, 413, "application/json", "{\"error\":\"large\"}", origin)
    val body = readBytes(input, request.contentLength).toString(Charsets.UTF_8)
    val secret = SECRET_FIELD.find(body)?.groupValues?.get(1) ?: ""
    val result = synchronized(pairingLock) {
      if (failedAttempts >= config.attempts) TransferPairResult.Locked
      else if (constantTimeEqual(secret, config.secret, SECRET_BYTES)) TransferPairResult.Accepted
      else {
        failedAttempts++
        TransferPairResult.RejectedWithLock(failedAttempts >= config.attempts && lockNotified.compareAndSet(false, true))
      }
    }
    if (result == TransferPairResult.Accepted) return send(output, 200, "application/json", "{\"token\":\"${jsonEscape(config.token)}\"}", origin)
    if (result == TransferPairResult.Locked) return send(output, 429, "application/json", "{\"error\":\"locked\"}", origin)
    if (result is TransferPairResult.RejectedWithLock && result.notify) onLocked()
    send(output, 403, "application/json", "{\"error\":\"secret\"}", origin)
  }

  private fun rpc(input: BufferedInputStream, output: BufferedOutputStream, request: HttpRequest, path: String, origin: String?) {
    if (request.contentLength > RPC_BODY_LIMIT) return send(output, 413, "application/json", "{\"error\":\"large\"}", origin)
    val name = decodeSegments(path.removePrefix("/v1/rpc/"))?.takeIf { it.isNotEmpty() && !it.contains('/') }
      ?: return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    val id = UUID.randomUUID().toString()
    val waiting = TransferPendingRpc()
    pending[id] = waiting
    try {
      val body = readBytes(input, request.contentLength).toString(Charsets.UTF_8)
      try {
        onRequest(TransferRequestEvent(id, name, body))
      } catch (_: Exception) {
        return send(output, 500, "application/json", "{\"error\":\"request\"}", origin)
      }
      val result = waiting.await(config.rpcTimeoutMillis)
        ?: TransferResponseResult(504, "{\"error\":\"timeout\"}")
      send(output, result.status, "application/json", result.body, origin)
    } finally {
      pending.remove(id)
    }
  }

  private fun download(output: BufferedOutputStream, request: HttpRequest, path: String, origin: String?) {
    val key = fileKey(path) ?: return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    val registration = registrations[key] as? TransferRegistration.Download
      ?: return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    val total: Long
    val input = try {
      total = files.length(registration.uri)
      if (total < 0) return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
      files.openInput(registration.uri)
    } catch (_: FileNotFoundException) {
      return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    }
    input.use { stream ->
      val range = request.header("range")?.let { parseRange(it, total) }
      if (request.header("range") != null && range == null) {
        return send(output, 416, "application/json", "{\"error\":\"range\"}", origin, mapOf(
          "Accept-Ranges" to "bytes",
          "Content-Range" to "bytes */$total",
        ))
      }
      val start = range?.first ?: 0L
      val end = range?.second ?: (total - 1)
      val count = if (total == 0L) 0 else end - start + 1
      val status = if (range == null) 200 else 206
      val headers = linkedMapOf("Accept-Ranges" to "bytes")
      if (range != null) headers["Content-Range"] = "bytes $start-$end/$total"
      registration.downloadName?.let { headers["Content-Disposition"] = disposition(it) }
      registration.contentType.takeIf(String::isNotBlank)?.let { headers["Content-Type"] = it.replace("\r", "").replace("\n", "") }
      headers["Content-Length"] = count.toString()
      val responseHeaders = responseHeaders(origin, headers)
      skipFully(stream, start)
      HttpResponse.writeHead(output, status, responseHeaders)
      val reporter = TransferProgressReporter(key, "download", count, onProgress)
      try {
        HttpResponse.readBody(stream, output, count) { copied -> reporter.update(copied.toLong()) }
        output.flush()
      } finally {
        reporter.finish()
      }
    }
  }

  private fun upload(socket: Socket, input: BufferedInputStream, output: BufferedOutputStream, request: HttpRequest, target: TransferRequestTarget, origin: String?) {
    val key = fileKey(target.path) ?: return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    val registration = registrations[key] as? TransferRegistration.Upload
      ?: return send(output, 404, "application/json", "{\"error\":\"not_found\"}", origin)
    val offset = queryValue(target.query, "offset")?.toLongOrNull()
      ?: return send(output, 400, "application/json", "{\"error\":\"offset\"}", origin)
    val currentLength = files.length(registration.uri)
    if (currentLength != offset) {
      drainRejectedUpload(socket, input, request.contentLength)
      return send(output, 409, "application/json", "{\"received\":$currentLength}", origin)
    }
    if (offset < 0 || offset > registration.bytes || request.contentLength > registration.bytes - offset) {
      drainRejectedUpload(socket, input, request.contentLength)
      return send(output, 413, "application/json", "{\"error\":\"large\"}", origin)
    }
    val reporter = TransferProgressReporter(key, "upload", registration.bytes, onProgress, initial = offset)
    try {
      val targetFile = files.openAppend(registration.uri)
      if (targetFile.currentLength != offset) {
        targetFile.output.close()
        drainRejectedUpload(socket, input, request.contentLength)
        return send(output, 409, "application/json", "{\"received\":${targetFile.currentLength}}", origin)
      }
      targetFile.output.use { stream ->
        HttpResponse.readBody(input, stream, request.contentLength) { copied -> reporter.update(copied.toLong()) }
        stream.flush()
        targetFile.sync()
      }
      send(output, 200, "application/json", "{\"received\":${offset + request.contentLength}}", origin)
    } finally {
      reporter.finish()
    }
  }

  private fun authorized(request: HttpRequest, query: String): Boolean {
    val bearer = request.header("authorization")?.takeIf { it.startsWith("Bearer ") }?.substring(7)
    val supplied = bearer ?: queryValue(query, "t") ?: return false
    return constantTimeEqual(supplied, config.token, TOKEN_BYTES)
  }

  private fun validHost(value: String?): Boolean {
    val host = value ?: return false
    val expected = "${config.host}:${listener?.localPort ?: return false}"
    return host.equals(expected, ignoreCase = true) ||
      LOOPBACK_HOST.matches(host)
  }

  private fun allowedOrigin(origin: String) = config.originPatterns.any { pattern ->
    Regex(pattern).matches(origin)
  }

  private fun responseHeaders(origin: String?, extra: Map<String, String> = emptyMap()): Map<String, String> {
    val headers = linkedMapOf(
      "Cache-Control" to "no-store",
      "Cross-Origin-Resource-Policy" to "cross-origin",
      "Vary" to "Origin",
    )
    if (origin != null && allowedOrigin(origin)) {
      headers["Access-Control-Allow-Origin"] = origin
      headers["Access-Control-Expose-Headers"] = "Content-Range, Content-Length, Accept-Ranges"
    }
    headers.putAll(extra)
    return headers
  }

  private fun send(
    output: BufferedOutputStream,
    status: Int,
    contentType: String,
    body: String,
    origin: String?,
    extra: Map<String, String> = emptyMap(),
  ) {
    val headers = linkedMapOf<String, String>()
    if (contentType.isNotEmpty()) headers["Content-Type"] = contentType
    headers.putAll(extra)
    HttpResponse.write(output, status, responseHeaders(origin, headers), body.toByteArray(Charsets.UTF_8))
  }

  private fun respondDirect(socket: Socket, status: Int, body: String) {
    runCatching {
      val output = BufferedOutputStream(socket.getOutputStream())
      HttpResponse.write(output, status, responseHeaders(null, mapOf("Content-Type" to "application/json")), body.toByteArray())
    }
  }

  private fun fileKey(path: String) = decodeSegments(path.removePrefix("/v1/files/"))

  private fun parseRange(header: String, total: Long): Pair<Long, Long>? {
    val match = RANGE.matchEntire(header) ?: return null
    val start = match.groupValues[1].toLongOrNull() ?: return null
    val requestedEnd = match.groupValues[2].takeIf(String::isNotEmpty)?.toLongOrNull() ?: total - 1
    if (start >= total || requestedEnd < start || total == 0L) return null
    return start to minOf(requestedEnd, total - 1)
  }

  private fun splitTarget(target: String): TransferRequestTarget {
    val separator = target.indexOf('?')
    return if (separator < 0) TransferRequestTarget(target, "") else TransferRequestTarget(target.substring(0, separator), target.substring(separator + 1))
  }

  private fun queryValue(query: String, key: String): String? = query.split('&').firstNotNullOfOrNull { part ->
    val pair = part.split('=', limit = 2)
    if (pair.size != 2 || decodeComponent(pair[0]) != key) null else decodeComponent(pair[1])
  }

  private fun decodeSegments(value: String): String? {
    val segments = value.split('/')
    if (segments.any(String::isEmpty)) return null
    val decoded = segments.map { decodeComponent(it) ?: return null }
    return decoded.joinToString("/")
  }

  private fun decodeComponent(value: String): String? = runCatching {
    URLDecoder.decode(value.replace("+", "%2B"), Charsets.UTF_8.name())
  }.getOrNull()

  private fun readBytes(input: BufferedInputStream, length: Long): ByteArray {
    val output = ByteArrayOutputStream(length.toInt())
    HttpResponse.readBody(input, output, length)
    return output.toByteArray()
  }

  private fun skipFully(input: java.io.InputStream, length: Long) {
    var remaining = length
    while (remaining > 0) {
      val skipped = input.skip(remaining)
      if (skipped > 0) remaining -= skipped
      else if (input.read() < 0) throw IOException("File ended before range") else remaining--
    }
  }

  private fun drainRejectedUpload(socket: Socket, input: BufferedInputStream, length: Long) {
    val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(config.readTimeoutMillis.toLong())
    val buffer = ByteArray(DRAIN_BUFFER_BYTES)
    var remaining = minOf(length, MAX_REJECTED_UPLOAD_DRAIN_BYTES)
    while (remaining > 0) {
      val timeoutMillis = TimeUnit.NANOSECONDS.toMillis(deadline - System.nanoTime()).toInt()
      if (timeoutMillis <= 0) break
      socket.soTimeout = minOf(config.readTimeoutMillis, timeoutMillis)
      val read = try {
        input.read(buffer, 0, minOf(buffer.size.toLong(), remaining).toInt())
      } catch (_: IOException) {
        -1
      }
      if (read <= 0) break
      remaining -= read
    }
    if (remaining > 0 || length > MAX_REJECTED_UPLOAD_DRAIN_BYTES) {
      runCatching { socket.shutdownInput() }
    }
  }

  private fun disposition(name: String): String {
    val safe = name.replace("\\", "_").replace("\"", "_").replace("\r", "_").replace("\n", "_")
    val encoded = URLEncoder.encode(name, Charsets.UTF_8.name()).replace("+", "%20")
    return "attachment; filename=\"$safe\"; filename*=UTF-8''$encoded"
  }

  private fun jsonEscape(value: String) = value.replace("\\", "\\\\").replace("\"", "\\\"")

  private fun constantTimeEqual(value: String, expected: String, length: Int): Boolean {
    val bytes = value.toByteArray(Charsets.UTF_8)
    val padded = ByteArray(length)
    bytes.copyInto(padded, endIndex = minOf(bytes.size, length))
    return MessageDigest.isEqual(padded, expected.toByteArray(Charsets.UTF_8)) && bytes.size == length
  }

  companion object {
    private const val PAIR_BODY_LIMIT = 1024L
    private const val RPC_BODY_LIMIT = 4L * 1024 * 1024
    private const val SECRET_BYTES = 6
    private const val TOKEN_BYTES = 43
    private const val DRAIN_BUFFER_BYTES = 64 * 1024
    private const val MAX_REJECTED_UPLOAD_DRAIN_BYTES = 1024L * 1024
    private val SECRET_FIELD = Regex("\"secret\"\\s*:\\s*\"([0-9A-HJKMNP-TV-Z]{6})\"")
    private val LOOPBACK_HOST = Regex("(?i)(127\\.0\\.0\\.1|localhost):[0-9]+")
    private val RANGE = Regex("bytes=([0-9]+)-([0-9]*)")

    private fun Socket.closeQuietly() = runCatching { close() }
  }
}
