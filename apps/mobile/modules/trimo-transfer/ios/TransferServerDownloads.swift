import Foundation
import Network

extension TransferServer {
  func download(_ client: TransferClient, request: HttpRequestHead, path: String, origin: String?) {
    guard
      let key = fileKey(path),
      case let .download(url, contentType, downloadName)? = registrations[key],
      let total = fileLength(url),
      let handle = try? FileHandle(forReadingFrom: url)
    else {
      sendJSON(client, status: 404, body: "{\"error\":\"not_found\"}", origin: origin)
      return
    }
    let rangeHeader = request.header("range")
    let range = rangeHeader.flatMap { parseRange($0, total: total) }
    if rangeHeader != nil, range == nil {
      try? handle.close()
      sendResponse(client, status: 416, contentType: "application/json", body: Data("{\"error\":\"range\"}".utf8), origin: origin, extra: [
        "Accept-Ranges": "bytes",
        "Content-Range": "bytes */\(total)",
      ])
      return
    }
    let start = range?.lowerBound ?? 0
    let count = total == 0 ? 0 : (range?.upperBound ?? (total - 1)) - start + 1
    do {
      try handle.seek(toOffset: UInt64(start))
    } catch {
      try? handle.close()
      sendJSON(client, status: 500, body: "{\"error\":\"file\"}", origin: origin)
      return
    }
    var headers = ["Accept-Ranges": "bytes", "Content-Length": String(count)]
    if let range { headers["Content-Range"] = "bytes \(range.lowerBound)-\(range.upperBound)/\(total)" }
    if let downloadName { headers["Content-Disposition"] = disposition(downloadName) }
    if !contentType.isEmpty { headers["Content-Type"] = contentType.replacingOccurrences(of: "\r", with: "").replacingOccurrences(of: "\n", with: "") }
    client.fileHandle = handle
    client.progress = TransferProgressReporter(key: key, direction: "download", total: count, report: onProgress)
    sendHead(client, status: range == nil ? 200 : 206, headers: responseHeaders(origin: origin, extra: headers)) { [weak self, weak client] in
      guard let self, let client else { return }
      self.sendDownloadChunk(client, remaining: count)
    }
  }

  func sendDownloadChunk(_ client: TransferClient, remaining: Int64) {
    guard let handle = client.fileHandle else { close(client); return }
    if remaining == 0 {
      client.progress?.finish()
      close(client)
      return
    }
    let count = Int(min(Int64(Self.fileChunkBytes), remaining))
    guard let data = try? handle.read(upToCount: count), !data.isEmpty else {
      close(client)
      return
    }
    client.connection.send(content: data, completion: .contentProcessed { [weak self, weak client] error in
      guard let self, let client else { return }
      self.queue.async { [weak self, weak client] in
        guard let self, let client else { return }
        guard error == nil else { self.close(client); return }
        self.touch(client)
        client.progress?.update(Int64(data.count))
        self.sendDownloadChunk(client, remaining: remaining - Int64(data.count))
      }
    })
  }

  func fileKey(_ path: String) -> String? {
    guard path.hasPrefix("/v1/files/") else { return nil }
    return decodePath(String(path.dropFirst("/v1/files/".count)))
  }

  func decodePath(_ path: String) -> String? {
    let segments = path.split(separator: "/", omittingEmptySubsequences: false)
    guard !segments.isEmpty, segments.allSatisfy({ !$0.isEmpty }) else { return nil }
    let decoded = segments.compactMap { String($0).removingPercentEncoding }
    guard decoded.count == segments.count else { return nil }
    return decoded.joined(separator: "/")
  }

  func splitTarget(_ target: String) -> (path: String, query: String) {
    guard let separator = target.firstIndex(of: "?") else { return (target, "") }
    return (String(target[..<separator]), String(target[target.index(after: separator)...]))
  }

  func queryValue(_ name: String, in query: String) -> String? {
    guard let components = URLComponents(string: "http://transfer.invalid/?\(query)") else { return nil }
    return components.queryItems?.first(where: { $0.name == name })?.value
  }

  func parseRange(_ value: String, total: Int64) -> ClosedRange<Int64>? {
    let pattern = "^bytes=([0-9]+)-([0-9]*)$"
    guard let expression = try? NSRegularExpression(pattern: pattern),
      let match = expression.firstMatch(in: value, range: NSRange(value.startIndex..., in: value)),
      let startRange = Range(match.range(at: 1), in: value),
      let start = Int64(value[startRange])
    else { return nil }
    let end: Int64
    if let endRange = Range(match.range(at: 2), in: value), !endRange.isEmpty {
      guard let parsedEnd = Int64(value[endRange]) else { return nil }
      end = parsedEnd
    } else {
      end = total - 1
    }
    guard total > 0, start < total, end >= start else { return nil }
    return start...min(end, total - 1)
  }

  func fileLength(_ url: URL) -> Int64? {
    guard let attributes = try? FileManager.default.attributesOfItem(atPath: url.path), let size = attributes[.size] as? NSNumber else { return nil }
    return size.int64Value
  }

  func disposition(_ name: String) -> String {
    let quoted = name.replacingOccurrences(of: "\\", with: "_").replacingOccurrences(of: "\"", with: "_").replacingOccurrences(of: "\r", with: "_").replacingOccurrences(of: "\n", with: "_")
    let allowed = Set(Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$&+-.^_`|~".utf8))
    let encoded = name.utf8.map { allowed.contains($0) ? String(UnicodeScalar($0)) : String(format: "%%%02X", $0) }.joined()
    return "attachment; filename=\"\(quoted)\"; filename*=UTF-8''\(encoded)"
  }

}
