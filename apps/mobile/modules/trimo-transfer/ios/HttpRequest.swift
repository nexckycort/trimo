import Foundation

struct HttpRequestHead {
  let method: String
  let target: String
  let headers: [String: String]
  let contentLength: Int64

  func header(_ name: String) -> String? {
    headers[name.lowercased()]
  }
}

struct ParsedRequestHead {
  let request: HttpRequestHead
  let bodyPrefix: Data
}

enum HttpParseError: Error {
  case badRequest
  case methodNotAllowed
  case lengthRequired
  case tooLarge
}

final class HttpRequestParser {
  private var buffer = Data()
  private static let separator = Data([13, 10, 13, 10])
  private static let maximumHeadBytes = 16 * 1024

  func append(_ data: Data) throws -> ParsedRequestHead? {
    buffer.append(data)
    guard let range = buffer.range(of: Self.separator) else {
      if buffer.count > Self.maximumHeadBytes { throw HttpParseError.tooLarge }
      return nil
    }
    guard range.upperBound <= Self.maximumHeadBytes else { throw HttpParseError.tooLarge }
    let bytes = Data(buffer[..<range.lowerBound])
    let remaining = Data(buffer[range.upperBound...])
    buffer.removeAll(keepingCapacity: false)
    return ParsedRequestHead(request: try Self.parse(bytes), bodyPrefix: remaining)
  }

  private static func parse(_ data: Data) throws -> HttpRequestHead {
    guard let text = String(data: data, encoding: .ascii) else { throw HttpParseError.badRequest }
    let lines = text.components(separatedBy: "\r\n")
    guard let line = lines.first else { throw HttpParseError.badRequest }
    let parts = line.split(separator: " ", omittingEmptySubsequences: false)
    guard parts.count == 3, parts[2] == "HTTP/1.1", !parts[1].isEmpty else {
      throw HttpParseError.badRequest
    }
    let method = String(parts[0])
    guard ["GET", "POST", "PUT", "OPTIONS"].contains(method) else { throw HttpParseError.methodNotAllowed }
    var headers: [String: String] = [:]
    for line in lines.dropFirst() where !line.isEmpty {
      guard let separator = line.firstIndex(of: ":") else { throw HttpParseError.badRequest }
      let name = String(line[..<separator]).trimmingCharacters(in: .whitespaces).lowercased()
      let value = String(line[line.index(after: separator)...]).trimmingCharacters(in: .whitespaces)
      guard !name.isEmpty, headers[name] == nil else { throw HttpParseError.badRequest }
      headers[name] = value
    }
    guard headers["transfer-encoding"] == nil else { throw HttpParseError.badRequest }
    let length: Int64
    if let value = headers["content-length"] {
      guard let parsed = Int64(value), parsed >= 0 else { throw HttpParseError.badRequest }
      length = parsed
    } else if method == "POST" || method == "PUT" {
      throw HttpParseError.lengthRequired
    } else {
      length = 0
    }
    return HttpRequestHead(method: method, target: String(parts[1]), headers: headers, contentLength: length)
  }
}
