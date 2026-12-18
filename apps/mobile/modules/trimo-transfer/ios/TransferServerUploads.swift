import Foundation
import Network

extension TransferServer {
  func upload(_ client: TransferClient, request: HttpRequestHead, target: (path: String, query: String), bodyPrefix: Data, origin: String?) {
    guard let key = fileKey(target.path), case let .upload(url, bytes)? = registrations[key] else {
      sendJSON(client, status: 404, body: "{\"error\":\"not_found\"}", origin: origin)
      return
    }
    guard let offsetText = queryValue("offset", in: target.query), let offset = Int64(offsetText) else {
      sendJSON(client, status: 400, body: "{\"error\":\"offset\"}", origin: origin)
      return
    }
    let current = fileLength(url) ?? 0
    if current != offset {
      drainThenRespond(client, request: request, prefix: bodyPrefix) { [weak self, weak client] in
        guard let self, let client else { return }
        self.sendJSON(client, status: 409, body: "{\"received\":\(current)}", origin: origin)
      }
      return
    }
    if offset < 0 || offset > bytes || request.contentLength > bytes - offset {
      drainThenRespond(client, request: request, prefix: bodyPrefix) { [weak self, weak client] in
        guard let self, let client else { return }
        self.sendJSON(client, status: 413, body: "{\"error\":\"large\"}", origin: origin)
      }
      return
    }
    do {
      try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      if !FileManager.default.fileExists(atPath: url.path) { FileManager.default.createFile(atPath: url.path, contents: nil) }
      let handle = try FileHandle(forWritingTo: url)
      let actual = Int64(try handle.seekToEnd())
      guard actual == offset else {
        try handle.close()
        drainThenRespond(client, request: request, prefix: bodyPrefix) { [weak self, weak client] in
          guard let self, let client else { return }
          self.sendJSON(client, status: 409, body: "{\"received\":\(actual)}", origin: origin)
        }
        return
      }
      client.fileHandle = handle
      client.uploadKey = key
      client.uploadTotal = bytes
      client.uploadedBytes = offset
      client.uploadRemaining = request.contentLength
      client.progress = TransferProgressReporter(key: key, direction: "upload", total: bytes, initial: offset, report: onProgress)
      consumeUploadData(client, data: bodyPrefix, origin: origin)
    } catch {
      sendJSON(client, status: 500, body: "{\"error\":\"file\"}", origin: origin)
    }
  }

  func consumeUploadData(_ client: TransferClient, data: Data, origin: String?) {
    let count = min(data.count, Int(min(client.uploadRemaining, Int64(Int.max))))
    if count > 0 {
      do {
        try client.fileHandle?.write(contentsOf: Data(data.prefix(count)))
      } catch {
        close(client)
        return
      }
      client.uploadedBytes += Int64(count)
      client.uploadRemaining -= Int64(count)
      client.progress?.update(Int64(count))
    }
    if client.uploadRemaining == 0 {
      do {
        try client.fileHandle?.synchronize()
        try client.fileHandle?.close()
        client.fileHandle = nil
        client.progress?.finish()
        sendJSON(client, status: 200, body: "{\"received\":\(client.uploadedBytes)}", origin: origin)
      } catch {
        close(client)
      }
      return
    }
    receiveUploadChunk(client, origin: origin)
  }

  func receiveUploadChunk(_ client: TransferClient, origin: String?) {
    let size = Int(min(Int64(Self.fileChunkBytes), client.uploadRemaining))
    client.connection.receive(minimumIncompleteLength: 1, maximumLength: size) { [weak self, weak client] data, _, complete, error in
      guard let self, let client else { return }
      self.queue.async { [weak self, weak client] in
        guard let self, let client, self.clients[ObjectIdentifier(client.connection)] != nil else { return }
        self.touch(client)
        if error != nil { self.close(client); return }
        if let data, !data.isEmpty {
          self.consumeUploadData(client, data: data, origin: origin)
          return
        }
        if complete { self.close(client); return }
        self.receiveUploadChunk(client, origin: origin)
      }
    }
  }

  func readJSONBody(
    _ client: TransferClient,
    request: HttpRequestHead,
    prefix: Data,
    limit: Int64,
    completion: @escaping (Data) -> Void
  ) {
    guard request.contentLength <= limit else {
      sendJSON(client, status: 413, body: "{\"error\":\"large\"}", origin: request.header("origin"))
      return
    }
    let initialCount = Int(min(Int64(prefix.count), request.contentLength))
    client.jsonBody = Data(prefix.prefix(initialCount))
    let remaining = request.contentLength - Int64(initialCount)
    receiveFixedBody(client, remaining: remaining, completion: completion)
  }

  func receiveFixedBody(_ client: TransferClient, remaining: Int64, completion: @escaping (Data) -> Void) {
    if remaining == 0 {
      let data = client.jsonBody
      client.jsonBody.removeAll(keepingCapacity: false)
      completion(data)
      return
    }
    client.connection.receive(minimumIncompleteLength: 1, maximumLength: Int(min(Int64(Self.fileChunkBytes), remaining))) { [weak self, weak client] data, _, complete, error in
      guard let self, let client else { return }
      self.queue.async { [weak self, weak client] in
        guard let self, let client, self.clients[ObjectIdentifier(client.connection)] != nil else { return }
        self.touch(client)
        if error != nil { self.close(client); return }
        if let data, !data.isEmpty {
          let count = Int(min(Int64(data.count), remaining))
          client.jsonBody.append(contentsOf: data.prefix(count))
          self.receiveFixedBody(client, remaining: remaining - Int64(count), completion: completion)
          return
        }
        if complete { self.close(client); return }
        self.receiveFixedBody(client, remaining: remaining, completion: completion)
      }
    }
  }

  func drainThenRespond(_ client: TransferClient, request: HttpRequestHead, prefix: Data, completion: @escaping () -> Void) {
    let limit = min(request.contentLength, Self.rejectedBodyDrainLimit)
    let initialCount = Int(min(Int64(prefix.count), limit))
    let remaining = limit - Int64(initialCount)
    if remaining == 0 {
      completion()
      return
    }
    drain(client, remaining: remaining, completion: completion)
  }

  func drain(_ client: TransferClient, remaining: Int64, completion: @escaping () -> Void) {
    if remaining == 0 {
      completion()
      return
    }
    client.connection.receive(minimumIncompleteLength: 1, maximumLength: Int(min(Int64(Self.fileChunkBytes), remaining))) { [weak self, weak client] data, _, complete, error in
      guard let self, let client else { return }
      self.queue.async { [weak self, weak client] in
        guard let self, let client, self.clients[ObjectIdentifier(client.connection)] != nil else { return }
        self.touch(client)
        if error != nil { self.close(client); return }
        if let data, !data.isEmpty {
          let count = Int(min(Int64(data.count), remaining))
          self.drain(client, remaining: remaining - Int64(count), completion: completion)
          return
        }
        if complete { completion(); return }
        self.drain(client, remaining: remaining, completion: completion)
      }
    }
  }

}
