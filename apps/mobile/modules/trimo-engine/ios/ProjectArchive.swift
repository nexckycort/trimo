import ExpoModulesCore
import Foundation

struct ArchiveEntry: Record {
  @Field var path: String = ""
  @Field var uri: String = ""
}

enum ArchiveError: Error {
  case busy
  case cancelled
  case noSpace
  case invalid
}

@MainActor
final class ProjectArchive {
  private var cancelCurrent: (() -> Void)?

  func pack(
    entries: [ArchiveEntry],
    name: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> String {
    await GalleryMedia.open(entries.map(\.uri))
    let items = entries.map { ArchiveItem(path: $0.path, uri: $0.uri) }
    return try await run { try ArchiveFiles.pack(items, name: name, onProgress: onProgress) }
  }

  func unpack(
    uri: String,
    directory: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String] {
    try await run { try ArchiveFiles.unpack(uri: uri, directory: directory, onProgress: onProgress) }
  }

  func cancel() {
    cancelCurrent?()
  }

  private func run<T: Sendable>(_ work: @escaping @Sendable () throws -> T) async throws -> T {
    guard cancelCurrent == nil else { throw ArchiveError.busy }
    let task = Task.detached(priority: .utility) { try work() }
    cancelCurrent = { task.cancel() }
    defer { cancelCurrent = nil }
    return try await task.value
  }
}

struct ArchiveItem: Sendable {
  let path: String
  let uri: String
}

enum ArchiveFiles {
  private static let spaceMargin: Int64 = 50 * 1024 * 1024

  static func pack(_ items: [ArchiveItem], name: String, onProgress: @escaping @Sendable (Double) -> Void) throws -> String {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent("archives", isDirectory: true)
    try? FileManager.default.removeItem(at: directory)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let output = directory.appendingPathComponent("\(safeName(name)).trimo")
    let sources = try items.map { item -> (path: String, url: URL) in
      guard isEntryName(item.path), case let url = resolveMediaURL(item.uri), url.isFileURL else { throw ArchiveError.invalid }
      return (item.path, url)
    }
    let total = sources.reduce(Int64(0)) { $0 + fileSize($1.url) }
    guard availableBytes(directory) >= total + spaceMargin else { throw ArchiveError.noSpace }

    let progress = ProgressReporter(total: total, report: onProgress)
    do {
      let writer = try ZipWriter(url: output)
      for source in sources {
        try writer.add(name: source.path, from: source.url) { bytes in
          if Task.isCancelled { throw ArchiveError.cancelled }
          progress.add(bytes)
        }
      }
      try writer.finish()
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw mapped(error)
    }
    return output.absoluteString
  }

  static func unpack(uri: String, directory: String, onProgress: @escaping @Sendable (Double) -> Void) throws -> [String] {
    guard let source = URL(string: uri), source.isFileURL, let target = URL(string: directory), target.isFileURL else {
      throw ArchiveError.invalid
    }
    let scoped = source.startAccessingSecurityScopedResource()
    defer { if scoped { source.stopAccessingSecurityScopedResource() } }
    try? FileManager.default.removeItem(at: target)
    try FileManager.default.createDirectory(at: target, withIntermediateDirectories: true)

    do {
      let reader = try ZipReader(url: source)
      let entries = reader.entries.filter { isEntryName($0.name) }
      guard !entries.isEmpty else { throw ArchiveError.invalid }
      let size = entries.reduce(UInt64(0)) { $0 + $1.size }
      guard size < UInt64(Int64.max / 2), availableBytes(target) >= Int64(size) + spaceMargin else { throw ArchiveError.noSpace }

      let compressed = entries.reduce(Int64(0)) { $0 + Int64(clamping: $1.compressedSize) }
      let progress = ProgressReporter(total: compressed, report: onProgress)
      for folder in ["media", "luts"] {
        try FileManager.default.createDirectory(
          at: target.appendingPathComponent(folder, isDirectory: true),
          withIntermediateDirectories: true
        )
      }
      for entry in entries {
        try reader.extract(entry, to: target.appendingPathComponent(entry.name)) { bytes in
          if Task.isCancelled { throw ArchiveError.cancelled }
          progress.add(bytes)
        }
      }
      return entries.map(\.name)
    } catch {
      try? FileManager.default.removeItem(at: target)
      throw mapped(error)
    }
  }

  static func isEntryName(_ name: String) -> Bool {
    if name == "manifest.json" || name == "project.json" { return true }
    if name.hasPrefix("luts/") && name.hasSuffix(".cube") {
      let base = name.dropFirst("luts/".count).dropLast(".cube".count)
      return !base.isEmpty && base.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }
    }
    guard name.hasPrefix("media/") else { return false }
    let file = name.dropFirst("media/".count)
    let parts = file.split(separator: ".", omittingEmptySubsequences: false)
    guard (1 ... 2).contains(parts.count), let base = parts.first, !base.isEmpty else { return false }
    let safeBase = base.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }
    let safeExtension = parts.count == 1
      || parts[1].count <= 8 && !parts[1].isEmpty && parts[1].allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber) }
    return safeBase && safeExtension
  }

  private static func mapped(_ error: Error) -> Error {
    if error is ZipError { return ArchiveError.invalid }
    let nsError = error as NSError
    let outOfSpace = (nsError.domain == NSCocoaErrorDomain && nsError.code == NSFileWriteOutOfSpaceError)
      || (nsError.domain == NSPOSIXErrorDomain && nsError.code == Int(ENOSPC))
    return outOfSpace ? ArchiveError.noSpace : error
  }

  private static func safeName(_ name: String) -> String {
    let kept = name.unicodeScalars.filter {
      CharacterSet.alphanumerics.contains($0) || $0 == " " || $0 == "-" || $0 == "_"
    }
    let trimmed = String(kept).trimmingCharacters(in: .whitespaces)
    return trimmed.isEmpty ? "Trimo project" : String(trimmed.prefix(80))
  }

  private static func fileSize(_ url: URL) -> Int64 {
    ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.int64Value ?? 0
  }

  private static func availableBytes(_ url: URL) -> Int64 {
    let values = try? url.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
    return values?.volumeAvailableCapacityForImportantUsage ?? Int64.max
  }
}

private final class ProgressReporter {
  private let total: Double
  private let report: @Sendable (Double) -> Void
  private var done: Double = 0
  private var last: Double = -1

  init(total: Int64, report: @escaping @Sendable (Double) -> Void) {
    self.total = Double(max(total, 1))
    self.report = report
  }

  func add(_ bytes: Int) {
    done += Double(bytes)
    let progress = min(done / total, 1)
    guard progress - last >= 0.01 else { return }
    last = progress
    report(progress)
  }
}
