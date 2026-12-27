import Foundation
import Network

extension TransferServer {
  func handleRequest(_ client: TransferClient, request: HttpRequestHead, bodyPrefix: Data) {
    let target = splitTarget(request.target)
    let origin = request.header("origin")
    guard validHost(request.header("host")) else {
      sendResponse(client, status: 403, contentType: "application/json", body: Data("{\"error\":\"host\"}".utf8), origin: origin)
      return
    }
    if request.method == "OPTIONS" {
      sendResponse(client, status: 204, contentType: nil, body: Data(), origin: origin, extra: [
        "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
        "Access-Control-Allow-Headers": "authorization, content-type, range",
        "Access-Control-Max-Age": "600",
        "Access-Control-Allow-Private-Network": "true",
      ])
      return
    }
    if target.path == "/", request.method == "GET" {
      sendResponse(client, status: 200, contentType: "text/html; charset=utf-8", body: Data(config.page.utf8), origin: origin)
      return
    }
    if target.path == "/v1/pair", request.method == "POST" {
      pair(client, request: request, bodyPrefix: bodyPrefix, origin: origin)
      return
    }
    guard target.path.hasPrefix("/v1/") else {
      sendJSON(client, status: 404, body: "{\"error\":\"not_found\"}", origin: origin)
      return
    }
    guard authorized(request, query: target.query) else {
      sendJSON(client, status: 401, body: "{\"error\":\"auth\"}", origin: origin)
      return
    }
    if target.path.hasPrefix("/v1/rpc/"), request.method == "POST" {
      rpc(client, request: request, path: target.path, bodyPrefix: bodyPrefix, origin: origin)
      return
    }
    if target.path.hasPrefix("/v1/files/"), request.method == "GET" {
      download(client, request: request, path: target.path, origin: origin)
      return
    }
    if target.path.hasPrefix("/v1/files/"), request.method == "PUT" {
      upload(client, request: request, target: target, bodyPrefix: bodyPrefix, origin: origin)
      return
    }
    sendJSON(client, status: 404, body: "{\"error\":\"not_found\"}", origin: origin)
  }

  func pair(_ client: TransferClient, request: HttpRequestHead, bodyPrefix: Data, origin: String?) {
    let ownOrigin = "http://\(config.host):\(listener?.port?.rawValue ?? 0)"
    if let origin, !allowedOrigin(origin), origin != ownOrigin {
      sendJSON(client, status: 403, body: "{\"error\":\"origin\"}", origin: origin)
      return
    }
    if failedAttempts >= config.attempts {
      sendJSON(client, status: 429, body: "{\"error\":\"locked\"}", origin: origin)
      return
    }
    guard request.contentLength <= Self.pairBodyLimit else {
      sendJSON(client, status: 413, body: "{\"error\":\"large\"}", origin: origin)
      return
    }
    readJSONBody(client, request: request, prefix: bodyPrefix) { [weak self, weak client] data in
      guard let self, let client else { return }
      guard self.failedAttempts < self.config.attempts else {
        self.sendJSON(client, status: 429, body: "{\"error\":\"locked\"}", origin: origin)
        return
      }
      let payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
      let secret = payload?["secret"] as? String ?? ""
      if Self.constantTimeEqual(secret, self.config.secret, length: 6) {
        self.sendJSON(client, status: 200, body: "{\"token\":\"\(Self.escapeJSON(self.config.token))\"}", origin: origin)
        return
      }
      self.failedAttempts += 1
      if self.failedAttempts >= self.config.attempts, !self.lockNotified {
        self.lockNotified = true
        self.onLocked()
      }
      self.sendJSON(client, status: 403, body: "{\"error\":\"secret\"}", origin: origin)
    }
  }

  func rpc(_ client: TransferClient, request: HttpRequestHead, path: String, bodyPrefix: Data, origin: String?) {
    guard request.contentLength <= Self.rpcBodyLimit else {
      sendJSON(client, status: 413, body: "{\"error\":\"large\"}", origin: origin)
      return
    }
    guard let name = decodePath(String(path.dropFirst("/v1/rpc/".count))), !name.contains("/") else {
      sendJSON(client, status: 404, body: "{\"error\":\"not_found\"}", origin: origin)
      return
    }
    readJSONBody(client, request: request, prefix: bodyPrefix) { [weak self, weak client] data in
      guard let self, let client else { return }
      let id = UUID().uuidString
      client.rpcID = id
      self.pendingRPC[id] = ObjectIdentifier(client.connection)
      let timeout = DispatchWorkItem { [weak self, weak client] in
        guard let self, let client, self.pendingRPC.removeValue(forKey: id) != nil else { return }
        client.rpcID = nil
        client.rpcTimeout = nil
        self.sendJSON(client, status: 504, body: "{\"error\":\"timeout\"}", origin: origin)
      }
      client.rpcTimeout = timeout
      self.queue.asyncAfter(deadline: .now() + self.rpcTimeout, execute: timeout)
      self.onRequest(TransferRequestEvent(id: id, name: name, body: String(decoding: data, as: UTF8.self)))
    }
  }

}
