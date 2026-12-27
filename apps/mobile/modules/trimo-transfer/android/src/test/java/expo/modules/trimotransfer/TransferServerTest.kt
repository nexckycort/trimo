package expo.modules.trimotransfer

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.util.Collections
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class TransferServerTest {
  private lateinit var directory: File
  private lateinit var server: TransferServer
  private var address = ""
  private var port = 0
  private val progress = Collections.synchronizedList(mutableListOf<TransferProgressEvent>())
  private val requests = Collections.synchronizedList(mutableListOf<TransferRequestEvent>())
  private val locked = Collections.synchronizedList(mutableListOf<Boolean>())
  private var respondToRequests = true

  @Before
  fun setUp() {
    directory = Files.createTempDirectory("trimo-transfer").toFile()
    startServer()
  }

  @After
  fun tearDown() {
    server.stop()
    directory.deleteRecursively()
  }

  @Test
  fun pairingAcceptsTheSecretAndRejectsMissesBeforeLocking() {
    assertEquals(
      403,
      request(
        "POST",
        "/v1/pair",
        mapOf("Origin" to "https://bad.example"),
        "{\"secret\":\"ABC123\"}",
      ).status,
    )
    val accepted = request("POST", "/v1/pair", body = "{\"secret\":\"ABC123\"}")
    assertEquals(200, accepted.status)
    assertEquals("{\"token\":\"$TOKEN\"}", accepted.text)

    assertEquals(403, request("POST", "/v1/pair", body = "{\"secret\":\"BAD123\"}").status)
    assertEquals(403, request("POST", "/v1/pair", body = "{\"secret\":\"BAD123\"}").status)
    assertEquals(429, request("POST", "/v1/pair", body = "{\"secret\":\"ABC123\"}").status)
    assertEquals(429, request("POST", "/v1/pair", body = "{\"secret\":\"BAD123\"}").status)
    assertEquals(1, locked.size)
  }

  @Test
  fun authenticatedRoutesRejectMissingAndWrongTokensAndAcceptQueryTokens() {
    registerDownload("offer/project.json", "payload")
    assertEquals(401, request("GET", "/v1/files/offer/project.json").status)
    assertEquals(401, request("GET", "/v1/files/offer/project.json", mapOf("Authorization" to "Bearer wrong")).status)
    val response = request("GET", "/v1/files/offer/project.json?t=$TOKEN")
    assertEquals(200, response.status)
    assertEquals("payload", response.text)
  }

  @Test
  fun rejectsUnexpectedHosts() {
    val response = request("GET", "/", host = "example.com")
    assertEquals(403, response.status)
  }

  @Test
  fun reflectsOnlyAllowedOriginsAndAnswersPrivateNetworkPreflights() {
    val allowed = request("GET", "/", mapOf("Origin" to ORIGIN))
    assertEquals(ORIGIN, allowed.headers["access-control-allow-origin"])
    val denied = request("GET", "/", mapOf("Origin" to "https://bad.example"))
    assertNull(denied.headers["access-control-allow-origin"])
    val options = request("OPTIONS", "/v1/files/offer/project.json", mapOf("Origin" to ORIGIN))
    assertEquals(204, options.status)
    assertEquals("true", options.headers["access-control-allow-private-network"])
    assertEquals("GET, POST, PUT, OPTIONS", options.headers["access-control-allow-methods"])
    assertEquals("no-store", options.headers["cache-control"])
    assertEquals("cross-origin", options.headers["cross-origin-resource-policy"])
  }

  @Test
  fun deletedDownloadIsNotAnEmptyFile() {
    registerDownload("offer/empty", "")
    assertEquals(200, authenticated("GET", "/v1/files/offer/empty").status)
    assertTrue(File(directory, "offer/empty").delete())
    assertEquals(404, authenticated("GET", "/v1/files/offer/empty").status)
    assertEquals(404, authenticated("GET", "/v1/files/offer/empty", mapOf("Range" to "bytes=0-")).status)
  }

  @Test
  fun streamsWholeAndSingleRangeDownloads() {
    registerDownload("offer/video.mp4", "abcdefghijklmnopqrstuvwxyz")
    val full = authenticated("GET", "/v1/files/offer/video.mp4")
    assertEquals(200, full.status)
    assertEquals("26", full.headers["content-length"])
    assertEquals("bytes", full.headers["accept-ranges"])
    assertEquals("abcdefghijklmnopqrstuvwxyz", full.text)

    server.serveFile("offer/named.mp4", File(directory, "offer/video.mp4").toURI().toString(), "video/mp4", "My video.mp4")
    val named = authenticated("GET", "/v1/files/offer/named.mp4")
    assertEquals("video/mp4", named.headers["content-type"])
    assertTrue(named.headers["content-disposition"]?.contains("filename*=UTF-8''My%20video.mp4") == true)

    val bounded = authenticated("GET", "/v1/files/offer/video.mp4", mapOf("Range" to "bytes=10-19"))
    assertEquals(206, bounded.status)
    assertEquals("bytes 10-19/26", bounded.headers["content-range"])
    assertEquals("klmnopqrst", bounded.text)

    val openEnded = authenticated("GET", "/v1/files/offer/video.mp4", mapOf("Range" to "bytes=10-"))
    assertEquals("klmnopqrstuvwxyz", openEnded.text)
    val unsatisfiable = authenticated("GET", "/v1/files/offer/video.mp4", mapOf("Range" to "bytes=30-"))
    assertEquals(416, unsatisfiable.status)
    assertEquals("bytes */26", unsatisfiable.headers["content-range"])
  }

  @Test
  fun appendsUploadsAndReportsResumeOffsetsAndDeclaredSizeErrors() {
    val destination = File(directory, "incoming/upload.trimo")
    server.acceptFile("incoming/id/project.json", destination.toURI().toString(), 10)

    val first = authenticated("PUT", "/v1/files/incoming/id/project.json?offset=0", body = "abc")
    assertEquals(200, first.status)
    assertEquals("{\"received\":3}", first.text)
    assertEquals("abc", destination.readText())

    val resumed = authenticated("PUT", "/v1/files/incoming/id/project.json?offset=3", body = "defg")
    assertEquals(200, resumed.status)
    assertEquals("abcdefg", destination.readText())

    val conflict = authenticated(
      "PUT",
      "/v1/files/incoming/id/project.json?offset=3",
      body = "x".repeat(300 * 1024),
    )
    assertEquals(409, conflict.status)
    assertEquals("{\"received\":7}", conflict.text)
    val tooLarge = authenticated("PUT", "/v1/files/incoming/id/project.json?offset=7", body = "1234")
    assertEquals(413, tooLarge.status)
    assertEquals("abcdefg", destination.readText())
    assertTrue(progress.any { it.direction == "upload" && it.done })
  }

  @Test
  fun rpcRequestsReachTheCallbackAndReturnItsResponseOrTimeout() {
    val reply = authenticated("POST", "/v1/rpc/info", body = "{\"ask\":true}")
    assertEquals(200, reply.status)
    assertEquals("{\"ok\":true}", reply.text)
    assertEquals("info", requests.single().name)
    assertEquals("{\"ask\":true}", requests.single().body)

    respondToRequests = false
    startServer(rpcTimeoutMillis = 200)
    val timeout = authenticated("POST", "/v1/rpc/status", body = "{}")
    assertEquals(504, timeout.status)
  }

  @Test
  fun stoppingClosesTheListenerAndReleasesItsPort() {
    val stoppedPort = port
    server.stop()
    ServerSocket(stoppedPort).use { socket -> assertEquals(stoppedPort, socket.localPort) }
  }

  private fun startServer(rpcTimeoutMillis: Long = 2_000) {
    if (::server.isInitialized) server.stop()
    server = TransferServer(
      TransferConfig("127.0.0.1", TOKEN, "ABC123", 2, "<html>fallback</html>", listOf("https://trimo-editor\\.evuo\\.cc"), rpcTimeoutMillis = rpcTimeoutMillis),
      TempTransferFiles(),
      { event ->
        requests += event
        if (respondToRequests) server.respond(event.id, 200, "{\"ok\":true}")
      },
      { event -> progress += event },
      { locked += true },
    )
    val started = server.start()
    address = started.first
    port = started.second
  }

  private fun registerDownload(key: String, value: String) {
    val file = File(directory, key)
    file.parentFile?.mkdirs()
    file.writeText(value)
    server.serveFile(key, file.toURI().toString(), "application/octet-stream", null)
  }

  private fun authenticated(
    method: String,
    target: String,
    headers: Map<String, String> = emptyMap(),
    body: String = "",
  ) = request(method, target, headers + ("Authorization" to "Bearer $TOKEN"), body)

  private fun request(
    method: String,
    target: String,
    headers: Map<String, String> = emptyMap(),
    body: String = "",
    host: String = "$address:$port",
  ): TestResponse = Socket("127.0.0.1", port).use { socket ->
    socket.soTimeout = 3_000
    val bytes = body.toByteArray(StandardCharsets.UTF_8)
    val output = socket.getOutputStream()
    output.write("$method $target HTTP/1.1\r\nHost: $host\r\nContent-Length: ${bytes.size}\r\n".toByteArray(StandardCharsets.US_ASCII))
    headers.forEach { (name, value) -> output.write("$name: $value\r\n".toByteArray(StandardCharsets.US_ASCII)) }
    output.write("Connection: close\r\n\r\n".toByteArray(StandardCharsets.US_ASCII))
    output.write(bytes)
    output.flush()
    val input = BufferedInputStream(socket.getInputStream())
    val statusLine = readLine(input)
    val responseHeaders = linkedMapOf<String, String>()
    while (true) {
      val line = readLine(input)
      if (line.isEmpty()) break
      val separator = line.indexOf(':')
      responseHeaders[line.substring(0, separator).lowercase()] = line.substring(separator + 1).trim()
    }
    val length = responseHeaders["content-length"]?.toInt() ?: 0
    val responseBody = input.readNBytes(length)
    TestResponse(statusLine.split(' ')[1].toInt(), responseHeaders, responseBody)
  }

  private fun readLine(input: BufferedInputStream): String {
    val bytes = ByteArrayOutputStream()
    while (true) {
      val next = input.read()
      if (next < 0) break
      if (next == '\n'.code) break
      if (next != '\r'.code) bytes.write(next)
    }
    return bytes.toString(StandardCharsets.US_ASCII)
  }

  private data class TestResponse(val status: Int, val headers: Map<String, String>, val body: ByteArray) {
    val text get() = body.toString(StandardCharsets.UTF_8)
  }

  private class TempTransferFiles : TransferFiles {
    override fun openInput(uri: String) = File(java.net.URI(uri)).inputStream()
    override fun length(uri: String) = File(java.net.URI(uri)).length()
    override fun openAppend(uri: String): AppendTarget {
      val file = File(java.net.URI(uri))
      file.parentFile?.mkdirs()
      val stream = FileOutputStream(file, true)
      return AppendTarget(stream, file.length()) { stream.fd.sync() }
    }
  }

  companion object {
    private const val TOKEN = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFG"
    private const val ORIGIN = "https://trimo-editor.evuo.cc"
  }
}
