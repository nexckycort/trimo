package expo.modules.trimotransfer

import android.media.MediaCodecList
import expo.modules.kotlin.Promise
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.Inet4Address
import java.net.InetAddress
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class TransferStartOptions : Record {
  @Field val token: String = ""
  @Field val secret: String = ""
  @Field val attempts: Int = 5
  @Field val page: String = ""
  @Field val originPatterns: List<String> = emptyList()
}

class TrimoTransferModule : Module() {
  @Volatile private var server: TransferServer? = null
  private val queue: ExecutorService = Executors.newSingleThreadExecutor()

  override fun definition() = ModuleDefinition {
    Name("TrimoTransfer")
    Events("onRequest", "onProgress", "onLocked")

    AsyncFunction("start") { options: TransferStartOptions, promise: Promise ->
      queue.execute {
        try {
          val host = privateIpv4Address() ?: return@execute promise.reject("NoNetwork", "No private IPv4 network is available", null)
          server?.stop()
          val created = TransferServer(
            TransferConfig(host, options.token, options.secret, options.attempts, options.page, options.originPatterns),
            AndroidTransferFiles(appContext.reactContext?.applicationContext ?: throw IllegalStateException("Application context is unavailable")),
            { event -> sendEvent("onRequest", mapOf("id" to event.id, "name" to event.name, "body" to event.body)) },
            { event -> sendEvent("onProgress", mapOf("key" to event.key, "direction" to event.direction, "bytes" to event.bytes.toDouble(), "total" to event.total.toDouble(), "done" to event.done)) },
            { sendEvent("onLocked", emptyMap<String, String>()) },
          )
          val (address, port) = created.start()
          server = created
          promise.resolve(mapOf("host" to address, "port" to port))
        } catch (error: Exception) {
          promise.reject("ERR_TRANSFER_START", error.message, error)
        }
      }
    }

    AsyncFunction("stop") { promise: Promise ->
      queue.execute {
        server?.stop()
        server = null
        promise.resolve(null)
      }
    }

    Function("serveFile") { key: String, uri: String, contentType: String, downloadName: String? ->
      server?.serveFile(key, uri, contentType, downloadName)
    }

    Function("acceptFile") { key: String, uri: String, bytes: Double ->
      server?.acceptFile(key, uri, bytes.toLong())
    }

    Function("removeFiles") { prefix: String ->
      server?.removeFiles(prefix)
    }

    Function("respond") { id: String, status: Int, body: String ->
      server?.respond(id, status, body)
    }

    AsyncFunction("videoDecoders") {
      videoDecoders()
    }

    OnDestroy {
      server?.stop()
      server = null
      queue.shutdownNow()
    }
  }

  private fun privateIpv4Address(): String? {
    val interfaces = runCatching { java.net.NetworkInterface.getNetworkInterfaces()?.toList().orEmpty() }.getOrDefault(emptyList())
    return interfaces
      .filter { network -> runCatching { network.isUp && !network.isLoopback }.getOrDefault(false) }
      .mapNotNull { network -> LOCAL_INTERFACES.indexOfFirst { network.name.startsWith(it, ignoreCase = true) }.takeIf { it >= 0 }?.let { it to network } }
      .sortedBy { it.first }
      .flatMap { (_, network) -> network.inetAddresses.toList().filterIsInstance<Inet4Address>() }
      .firstOrNull { isPrivate(it) }
      ?.hostAddress
  }

  private fun isPrivate(address: InetAddress): Boolean {
    val bytes = address.address.map { it.toInt() and 0xff }
    if (bytes.size != 4) return false
    val value = bytes.fold(0L) { result, byte -> (result shl 8) or byte.toLong() }
    return value in 0x0a000000L..0x0affffffL ||
      value in 0xac100000L..0xac1fffffL ||
      value in 0xc0a80000L..0xc0a8ffffL ||
      value in 0xa9fe0000L..0xa9feffffL ||
      value in 0x64400000L..0x647fffffL
  }

  private companion object {
    // Mobile data interfaces (rmnet, ccmni) also carry private carrier addresses that no PC can reach.
    val LOCAL_INTERFACES = listOf("wlan", "swlan", "softap", "ap", "wifi", "eth")
  }

  private fun videoDecoders(): List<Map<String, Any>> {
    val mediaTypes = listOf(
      "video/avc" to "avc",
      "video/hevc" to "hevc",
      "video/x-vnd.on2.vp8" to "vp8",
      "video/x-vnd.on2.vp9" to "vp9",
      "video/av01" to "av1",
    )
    val largest = mutableMapOf<String, Pair<Int, Int>>()
    MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
      .filterNot { it.isEncoder }
      .forEach { codec ->
        mediaTypes.forEach { (mime, family) ->
          if (codec.supportedTypes.any { it.equals(mime, true) }) {
            runCatching {
              val capabilities = codec.getCapabilitiesForType(mime).videoCapabilities ?: return@runCatching
              val width = capabilities.supportedWidths.upper
              val height = capabilities.getSupportedHeightsFor(width).upper
              val current = largest[family]
              if (current == null || width.toLong() * height > current.first.toLong() * current.second) {
                largest[family] = width to height
              }
            }
          }
        }
      }
    return largest.map { (codec, size) ->
      mapOf("codec" to codec, "maxWidth" to size.first, "maxHeight" to size.second)
    }
  }
}
