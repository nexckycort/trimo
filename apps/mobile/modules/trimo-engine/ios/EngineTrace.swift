import Foundation
import os

enum EngineTrace {
  private static let signposter = OSSignposter(subsystem: "com.vornway.trimo", category: .pointsOfInterest)
  private static let lock = NSLock()
  private static var open: [String: OSSignpostIntervalState] = [:]

  static func begin(_ name: String) {
    guard signposter.isEnabled else { return }
    lock.lock()
    defer { lock.unlock() }
    guard open[name] == nil else { return }
    open[name] = signposter.beginInterval("trimo", id: signposter.makeSignpostID(), "\(name, privacy: .public)")
  }

  static func end(_ name: String) {
    lock.lock()
    let state = open.removeValue(forKey: name)
    lock.unlock()
    guard let state else { return }
    signposter.endInterval("trimo", state)
  }

  static func mark(_ name: String) {
    signposter.emitEvent("trimo", "\(name, privacy: .public)")
  }
}
