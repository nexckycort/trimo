import Foundation
import Network

final class TransferServer {
  var config: TransferStartConfig
  let onRequest: (TransferRequestEvent) -> Void
  let onProgress: (TransferProgressEvent) -> Void
  let onLocked: () -> Void
  let queue = DispatchQueue(label: "com.trimo.transfer", qos: .userInitiated)
  var listener: NWListener?
  var clients: [ObjectIdentifier: TransferClient] = [:]
  var overflowConnections: [ObjectIdentifier: NWConnection] = [:]
  var registrations: [String: TransferRegistration] = [:]
  var pendingRPC: [String: ObjectIdentifier] = [:]
  var failedAttempts = 0
  var lockNotified = false
  var startCompletion: ((Result<TransferAddress, Error>) -> Void)?
  var isStopped = false
  let idleTimeout: TimeInterval
  let rpcTimeout: TimeInterval

  init(
    config: TransferStartConfig,
    idleTimeout: TimeInterval = 30,
    rpcTimeout: TimeInterval = 30,
    onRequest: @escaping (TransferRequestEvent) -> Void,
    onProgress: @escaping (TransferProgressEvent) -> Void,
    onLocked: @escaping () -> Void
  ) {
    self.config = config
    self.idleTimeout = idleTimeout
    self.rpcTimeout = rpcTimeout
    self.onRequest = onRequest
    self.onProgress = onProgress
    self.onLocked = onLocked
  }

  func start(completion: @escaping (Result<TransferAddress, Error>) -> Void) {
    queue.async { [weak self] in
      guard let self else { return }
      guard self.listener == nil else {
        completion(.failure(TransferServerError.alreadyStarted))
        return
      }
      self.isStopped = false
      self.startCompletion = completion
      do {
        let listener = try NWListener(using: .tcp)
        self.listener = listener
        listener.stateUpdateHandler = { [weak self] state in
          guard let self else { return }
          self.handleListenerState(state)
        }
        listener.newConnectionHandler = { [weak self] connection in
          guard let self else {
            connection.cancel()
            return
          }
          self.accept(connection)
        }
        listener.start(queue: self.queue)
      } catch {
        self.finishStart(.failure(error))
      }
    }
  }

  func stop(completion: (() -> Void)? = nil) {
    queue.async { [weak self] in
      guard let self else { completion?(); return }
      self.isStopped = true
      self.listener?.cancel()
      self.listener = nil
      self.startCompletion = nil
      self.pendingRPC.removeAll()
      self.registrations.removeAll()
      self.config = TransferStartConfig(host: self.config.host, token: "", secret: "", attempts: 0, page: "", originPatterns: [])
      Array(self.clients.values).forEach(self.close)
      Array(self.overflowConnections.values).forEach { $0.cancel() }
      self.overflowConnections.removeAll()
      completion?()
    }
  }

  func serveFile(key: String, uri: String, contentType: String, downloadName: String?) {
    queue.async { [weak self] in
      guard let self, let url = Self.fileURL(uri) else { return }
      self.registrations[key] = .download(url, contentType, downloadName)
    }
  }

  func acceptFile(key: String, uri: String, bytes: Int64) {
    queue.async { [weak self] in
      guard let self, let url = Self.fileURL(uri), bytes >= 0 else { return }
      self.registrations[key] = .upload(url, bytes)
    }
  }

  func removeFiles(prefix: String) {
    queue.async { [weak self] in
      guard let self else { return }
      self.registrations.keys.filter { $0.hasPrefix(prefix) }.forEach { self.registrations.removeValue(forKey: $0) }
    }
  }

  func respond(id: String, status: Int, body: String) {
    queue.async { [weak self] in
      guard
        let self,
        let identity = self.pendingRPC.removeValue(forKey: id),
        let client = self.clients[identity]
      else { return }
      client.rpcTimeout?.cancel()
      client.rpcTimeout = nil
      client.rpcID = nil
      self.sendResponse(client, status: min(max(status, 200), 599), contentType: "application/json", body: Data(body.utf8), origin: client.request?.header("origin"))
    }
  }

  private func handleListenerState(_ state: NWListener.State) {
    switch state {
    case .setup, .waiting(_):
      break
    case .ready:
      guard let port = listener?.port?.rawValue else {
        finishStart(.failure(TransferServerError.listenerFailed))
        return
      }
      finishStart(.success(TransferAddress(host: config.host, port: port)))
    case .failed(let error):
      finishStart(.failure(error))
      listener = nil
    case .cancelled:
      if !isStopped { finishStart(.failure(TransferServerError.listenerFailed)) }
    }
  }

  private func finishStart(_ result: Result<TransferAddress, Error>) {
    let completion = startCompletion
    startCompletion = nil
    completion?(result)
  }

  private func accept(_ connection: NWConnection) {
    guard !isStopped else {
      connection.cancel()
      return
    }
    guard clients.count < 8 else {
      overflowConnections[ObjectIdentifier(connection)] = connection
      connection.start(queue: queue)
      let body = Data("{\"error\":\"busy\"}".utf8)
      let headers = commonHeaders(origin: nil).merging(["Content-Type": "application/json", "Content-Length": String(body.count)]) { _, new in new }
      sendDirect(connection, response(status: 503, headers: headers, body: body))
      return
    }
    let client = TransferClient(connection: connection)
    let identity = ObjectIdentifier(connection)
    clients[identity] = client
    connection.stateUpdateHandler = { [weak self, weak connection] state in
      guard let self, let connection else { return }
      self.queue.async { [weak self, weak connection] in
        guard let self, let connection else { return }
        self.handleConnectionState(state, connection: connection)
      }
    }
    connection.start(queue: queue)
    resetTimeout(client)
  }

  private func handleConnectionState(_ state: NWConnection.State, connection: NWConnection) {
    guard let client = clients[ObjectIdentifier(connection)] else { return }
    switch state {
    case .setup, .preparing, .waiting(_):
      break
    case .ready:
      receiveHead(client)
    case .failed(_), .cancelled:
      close(client)
    }
  }

  private func receiveHead(_ client: TransferClient) {
    guard clients[ObjectIdentifier(client.connection)] != nil else { return }
    client.connection.receive(minimumIncompleteLength: 1, maximumLength: 16 * 1024) { [weak self, weak client] data, _, complete, error in
      guard let self, let client else { return }
      self.queue.async { [weak self, weak client] in
        guard let self, let client, self.clients[ObjectIdentifier(client.connection)] != nil else { return }
        self.touch(client)
        if error != nil {
          self.close(client)
          return
        }
        if let data, !data.isEmpty {
          do {
            if let parsed = try client.parser.append(data) {
              client.request = parsed.request
              self.handleRequest(client, request: parsed.request, bodyPrefix: parsed.bodyPrefix)
              return
            }
          } catch let error as HttpParseError {
            self.sendParseError(client, error)
            return
          } catch {
            self.sendResponse(client, status: 400, contentType: "text/plain; charset=utf-8", body: Data("Bad request".utf8), origin: nil)
            return
          }
        }
        if complete {
          self.close(client)
          return
        }
        self.receiveHead(client)
      }
    }
  }

  func authorized(_ request: HttpRequestHead, query: String) -> Bool {
    let bearer = request.header("authorization").flatMap { $0.hasPrefix("Bearer ") ? String($0.dropFirst(7)) : nil }
    guard let token = bearer ?? queryValue("t", in: query) else { return false }
    return Self.constantTimeEqual(token, config.token, length: 43)
  }

  func validHost(_ value: String?) -> Bool {
    guard let value else { return false }
    let expected = "\(config.host):\(listener?.port?.rawValue ?? 0)"
    if value.caseInsensitiveCompare(expected) == .orderedSame { return true }
    return Self.matches(value, pattern: "(?i)^(127\\.0\\.0\\.1|localhost):[0-9]+$")
  }

  func allowedOrigin(_ origin: String) -> Bool {
    config.originPatterns.contains { Self.matches(origin, pattern: $0) }
  }

  func commonHeaders(origin: String?) -> [String: String] {
    var headers = [
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Vary": "Origin",
    ]
    if let origin, allowedOrigin(origin) {
      headers["Access-Control-Allow-Origin"] = origin
      headers["Access-Control-Expose-Headers"] = "Content-Range, Content-Length, Accept-Ranges"
    }
    return headers
  }

  func responseHeaders(origin: String?, extra: [String: String]) -> [String: String] {
    commonHeaders(origin: origin).merging(extra) { _, new in new }
  }

  func sendJSON(_ client: TransferClient, status: Int, body: String, origin: String?) {
    sendResponse(client, status: status, contentType: "application/json", body: Data(body.utf8), origin: origin)
  }

  func sendResponse(
    _ client: TransferClient,
    status: Int,
    contentType: String?,
    body: Data,
    origin: String?,
    extra: [String: String] = [:]
  ) {
    var headers = responseHeaders(origin: origin, extra: extra)
    if let contentType { headers["Content-Type"] = contentType }
    headers["Content-Length"] = String(body.count)
    send(client.connection, response(status: status, headers: headers, body: body)) { [weak self, weak client] in
      guard let self, let client else { return }
      self.close(client)
    }
  }

  func sendHead(_ client: TransferClient, status: Int, headers: [String: String], completion: @escaping () -> Void) {
    send(client.connection, response(status: status, headers: headers, body: Data())) { [weak self, weak client] in
      guard let self, let client else { return }
      self.touch(client)
      completion()
    }
  }

  func sendDirect(_ connection: NWConnection, _ data: Data) {
    connection.send(content: data, completion: .contentProcessed { [weak self, weak connection] _ in
      guard let self, let connection else { return }
      self.queue.async { [weak self, weak connection] in
        guard let self, let connection else { return }
        self.overflowConnections.removeValue(forKey: ObjectIdentifier(connection))
        connection.cancel()
      }
    })
  }

  func send(_ connection: NWConnection, _ data: Data, completion: @escaping () -> Void) {
    connection.send(content: data, completion: .contentProcessed { [weak self, weak connection] error in
      guard let self, let connection else { return }
      self.queue.async { [weak self, weak connection] in
        guard let self, let connection else { return }
        if error != nil, let client = self.clients[ObjectIdentifier(connection)] { self.close(client); return }
        completion()
      }
    })
  }

  func response(status: Int, headers: [String: String], body: Data) -> Data {
    let reason = Self.reason(status)
    var data = Data("HTTP/1.1 \(status) \(reason)\r\n".utf8)
    headers.forEach { name, value in data.append(Data("\(name): \(value)\r\n".utf8)) }
    data.append(Data("Connection: close\r\n\r\n".utf8))
    data.append(body)
    return data
  }

  private func resetTimeout(_ client: TransferClient) {
    client.timeout?.cancel()
    let timeout = DispatchWorkItem { [weak self, weak connection = client.connection] in
      guard let self, let connection, let client = self.clients[ObjectIdentifier(connection)] else { return }
      self.close(client)
    }
    client.timeout = timeout
    queue.asyncAfter(deadline: .now() + idleTimeout, execute: timeout)
  }

  func touch(_ client: TransferClient) {
    resetTimeout(client)
  }

  func close(_ client: TransferClient) {
    let identity = ObjectIdentifier(client.connection)
    guard clients.removeValue(forKey: identity) != nil else { return }
    client.timeout?.cancel()
    client.rpcTimeout?.cancel()
    if let rpcID = client.rpcID { pendingRPC.removeValue(forKey: rpcID) }
    try? client.fileHandle?.close()
    client.fileHandle = nil
    client.progress?.finish()
    client.connection.stateUpdateHandler = nil
    client.connection.cancel()
  }

  private func sendParseError(_ client: TransferClient, _ error: HttpParseError) {
    let status: Int
    let message: String
    switch error {
    case .badRequest: status = 400; message = "Bad request"
    case .methodNotAllowed: status = 405; message = "Method not allowed"
    case .lengthRequired: status = 411; message = "Content-Length is required"
    case .tooLarge: status = 431; message = "Request headers too large"
    }
    sendResponse(client, status: status, contentType: "text/plain; charset=utf-8", body: Data(message.utf8), origin: nil)
  }

  private static func fileURL(_ value: String) -> URL? {
    guard let url = URL(string: value), url.isFileURL else { return nil }
    return url
  }

  static func matches(_ value: String, pattern: String) -> Bool {
    guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
    return regex.firstMatch(in: value, range: NSRange(value.startIndex..., in: value)) != nil
  }

  static func constantTimeEqual(_ value: String, _ expected: String, length: Int) -> Bool {
    let valueBytes = Array(value.utf8)
    let expectedBytes = Array(expected.utf8)
    var difference = UInt8(valueBytes.count == length && expectedBytes.count == length ? 0 : 1)
    for index in 0..<length {
      difference |= (index < valueBytes.count ? valueBytes[index] : 0) ^ (index < expectedBytes.count ? expectedBytes[index] : 0)
    }
    return difference == 0
  }

  static func escapeJSON(_ value: String) -> String {
    value.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
  }

  static func reason(_ status: Int) -> String {
    switch status {
    case 200: return "OK"
    case 204: return "No Content"
    case 206: return "Partial Content"
    case 400: return "Bad Request"
    case 401: return "Unauthorized"
    case 403: return "Forbidden"
    case 404: return "Not Found"
    case 405: return "Method Not Allowed"
    case 409: return "Conflict"
    case 411: return "Length Required"
    case 413: return "Content Too Large"
    case 416: return "Range Not Satisfiable"
    case 429: return "Too Many Requests"
    case 431: return "Request Header Fields Too Large"
    case 500: return "Internal Server Error"
    case 503: return "Service Unavailable"
    case 504: return "Gateway Timeout"
    default: return "Error"
    }
  }

  static let pairBodyLimit: Int64 = 1_024
  static let rpcBodyLimit: Int64 = 4 * 1_024 * 1_024
  static let rejectedBodyDrainLimit: Int64 = 1 * 1_024 * 1_024
  static let fileChunkBytes = 64 * 1_024
}

enum TransferRegistration {
  case download(URL, String, String?)
  case upload(URL, Int64)
}

private enum TransferServerError: Error {
  case alreadyStarted
  case listenerFailed
}

final class TransferClient {
  let connection: NWConnection
  let parser = HttpRequestParser()
  var request: HttpRequestHead?
  var timeout: DispatchWorkItem?
  var rpcTimeout: DispatchWorkItem?
  var rpcID: String?
  var jsonBody = Data()
  var fileHandle: FileHandle?
  var progress: TransferProgressReporter?
  var uploadKey = ""
  var uploadTotal: Int64 = 0
  var uploadedBytes: Int64 = 0
  var uploadRemaining: Int64 = 0

  init(connection: NWConnection) {
    self.connection = connection
  }
}
