import Foundation

struct TransferAddress {
  let host: String
  let port: UInt16
}

struct TransferRequestEvent {
  let id: String
  let name: String
  let body: String
}

struct TransferProgressEvent {
  let key: String
  let direction: String
  let bytes: Int64
  let total: Int64
  let done: Bool
}

struct TransferStartConfig {
  let host: String
  let token: String
  let secret: String
  let attempts: Int
  let page: String
  let originPatterns: [String]
}

final class TransferProgressReporter {
  private let key: String
  private let direction: String
  private let total: Int64
  private let report: (TransferProgressEvent) -> Void
  private var bytes: Int64
  private var lastReport: UInt64 = 0
  private var finished = false

  init(key: String, direction: String, total: Int64, initial: Int64 = 0, report: @escaping (TransferProgressEvent) -> Void) {
    self.key = key
    self.direction = direction
    self.total = total
    self.bytes = initial
    self.report = report
  }

  func update(_ amount: Int64) {
    bytes += amount
    let now = DispatchTime.now().uptimeNanoseconds
    if now - lastReport >= 250_000_000 {
      lastReport = now
      report(TransferProgressEvent(key: key, direction: direction, bytes: bytes, total: total, done: false))
    }
  }

  func finish() {
    guard !finished else { return }
    finished = true
    report(TransferProgressEvent(key: key, direction: direction, bytes: bytes, total: total, done: true))
  }
}
