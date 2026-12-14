import CoreMedia
import Darwin
import ExpoModulesCore
import Foundation
import VideoToolbox

struct TransferStartOptions: Record {
  @Field var token = ""
  @Field var secret = ""
  @Field var attempts = 5
  @Field var page = ""
  @Field var originPatterns: [String] = []
}

public final class TrimoTransferModule: Module {
  private var server: TransferServer?
  private let queue = DispatchQueue(label: "com.trimo.transfer.module")

  public func definition() -> ModuleDefinition {
    Name("TrimoTransfer")
    Events("onRequest", "onProgress", "onLocked")

    AsyncFunction("start") { [weak self] (options: TransferStartOptions, promise: Promise) in
      guard let self, let host = Self.privateIPv4Address() else {
        promise.reject("NoNetwork", "No private IPv4 network is available", nil)
        return
      }
      self.queue.async { [weak self] in
        guard let self else { return }
        let start = { [weak self] in
          guard let self else { return }
          let created = TransferServer(
            config: TransferStartConfig(
              host: host,
              token: options.token,
              secret: options.secret,
              attempts: options.attempts,
              page: options.page,
              originPatterns: options.originPatterns
            ),
            onRequest: { [weak self] event in
              self?.sendEvent("onRequest", ["id": event.id, "name": event.name, "body": event.body])
            },
            onProgress: { [weak self] event in
              self?.sendEvent("onProgress", [
                "key": event.key,
                "direction": event.direction,
                "bytes": Double(event.bytes),
                "total": Double(event.total),
                "done": event.done,
              ])
            },
            onLocked: { [weak self] in self?.sendEvent("onLocked", [:]) }
          )
          self.server = created
          created.start { result in
            switch result {
            case .success(let address):
              promise.resolve(["host": address.host, "port": address.port])
            case .failure(let error):
              self.queue.async { [weak self] in self?.server = nil }
              promise.reject("ERR_TRANSFER_START", error.localizedDescription, error)
            }
          }
        }
        if let previous = self.server { previous.stop(completion: start) }
        else { start() }
      }
    }

    AsyncFunction("stop") { [weak self] (promise: Promise) in
      guard let self else { promise.resolve(nil); return }
      self.queue.async { [weak self] in
        guard let self else { promise.resolve(nil); return }
        guard let server = self.server else {
          promise.resolve(nil)
          return
        }
        server.stop { [weak self] in
          self?.server = nil
          promise.resolve(nil)
        }
      }
    }

    Function("serveFile") { [weak self] (key: String, uri: String, contentType: String, downloadName: String?) in
      self?.queue.async { [weak self] in self?.server?.serveFile(key: key, uri: uri, contentType: contentType, downloadName: downloadName) }
    }

    Function("acceptFile") { [weak self] (key: String, uri: String, bytes: Double) in
      self?.queue.async { [weak self] in self?.server?.acceptFile(key: key, uri: uri, bytes: Int64(bytes)) }
    }

    Function("removeFiles") { [weak self] (prefix: String) in
      self?.queue.async { [weak self] in self?.server?.removeFiles(prefix: prefix) }
    }

    Function("respond") { [weak self] (id: String, status: Int, body: String) in
      self?.queue.async { [weak self] in self?.server?.respond(id: id, status: status, body: body) }
    }

    AsyncFunction("videoDecoders") { Self.videoDecoders() }

    OnAppEntersBackground { [weak self] in
      self?.queue.async { [weak self] in
        guard let self else { return }
        let server = self.server
        server?.stop { [weak self, server] in
          self?.server = nil
        }
      }
    }

    OnDestroy { [weak self] in
      self?.queue.async { [weak self] in
        guard let self else { return }
        let server = self.server
        server?.stop { [weak self, server] in
          self?.server = nil
        }
      }
    }
  }

  private static func privateIPv4Address() -> String? {
    var interfaces: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&interfaces) == 0, let first = interfaces else { return nil }
    defer { freeifaddrs(interfaces) }
    var candidates: [(Int, String)] = []
    var current: UnsafeMutablePointer<ifaddrs>? = first
    while let interface = current {
      defer { current = interface.pointee.ifa_next }
      let flags = Int32(interface.pointee.ifa_flags)
      guard flags & IFF_UP != 0, flags & IFF_LOOPBACK == 0, let address = interface.pointee.ifa_addr, address.pointee.sa_family == UInt8(AF_INET) else { continue }
      let name = String(cString: interface.pointee.ifa_name)
      let rank = name == "en0" ? 0 : name.hasPrefix("bridge") ? 1 : name.hasPrefix("en") && !name.hasPrefix("pdp_ip") ? 2 : -1
      guard rank >= 0, let host = Self.hostAddress(address), Self.isPrivateIPv4(host) else { continue }
      candidates.append((rank, host))
    }
    return candidates.sorted { $0.0 < $1.0 }.first?.1
  }

  private static func hostAddress(_ address: UnsafeMutablePointer<sockaddr>) -> String? {
    var buffer = [CChar](repeating: 0, count: Int(NI_MAXHOST))
    let result = getnameinfo(address, socklen_t(address.pointee.sa_len), &buffer, socklen_t(buffer.count), nil, 0, NI_NUMERICHOST)
    return result == 0 ? String(cString: buffer) : nil
  }

  private static func isPrivateIPv4(_ host: String) -> Bool {
    let bytes = host.split(separator: ".").compactMap { UInt8($0) }
    guard bytes.count == 4 else { return false }
    let value = bytes.reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
    return value >= 0x0a000000 && value <= 0x0affffff ||
      value >= 0xac100000 && value <= 0xac1fffff ||
      value >= 0xc0a80000 && value <= 0xc0a8ffff ||
      value >= 0xa9fe0000 && value <= 0xa9feffff ||
      value >= 0x64400000 && value <= 0x647fffff
  }

  private static func videoDecoders() -> [[String: Any]] {
    var decoders: [[String: Any]] = [
      ["codec": "avc", "maxWidth": 3840, "maxHeight": 2160],
      ["codec": "hevc", "maxWidth": 3840, "maxHeight": 2160],
    ]
    if #available(iOS 17.0, *), VTIsHardwareDecodeSupported(kCMVideoCodecType_AV1) {
      decoders.append(["codec": "av1", "maxWidth": 3840, "maxHeight": 2160])
    }
    return decoders
  }
}
