import Foundation
import Network
import Darwin

struct TestResponse {
  let status: Int
  let headers: [AnyHashable: Any]
  let body: Data
}

final class TransferFixture {
  let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
  let token = String(repeating: "t", count: 43)
  let secret = "ABC123"
  let lock = NSLock()
  var requestEvent: TransferRequestEvent?
  var lockCount = 0
  var server: TransferServer!
  var port: UInt16 = 0
  let startResult = DispatchSemaphore(value: 0)
  var address: TransferAddress?
  var startError: Error?

  init() throws {
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    server = TransferServer(
      config: TransferStartConfig(
        host: "127.0.0.1",
        token: token,
        secret: secret,
        attempts: 3,
        page: "<html>fallback</html>",
        originPatterns: ["^https://editor\\.trimo\\.app$"]
      ),
      idleTimeout: 3,
      rpcTimeout: 0.2,
      onRequest: { [weak self] event in
        self?.lock.lock()
        self?.requestEvent = event
        self?.lock.unlock()
        if event.name == "echo" { self?.server.respond(id: event.id, status: 200, body: "{\"ok\":true}") }
      },
      onProgress: { _ in },
      onLocked: { [weak self] in
        guard let self else { return }
        self.lock.lock()
        self.lockCount += 1
        self.lock.unlock()
      }
    )
    server.start { [weak self] result in
      switch result {
      case .success(let address): self?.address = address
      case .failure(let error): self?.startError = error
      }
      self?.startResult.signal()
    }
    guard startResult.wait(timeout: .now() + 3) == .success, startError == nil, let address else {
      throw startError ?? TestFailure.failed("listener start")
    }
    port = address.port
  }

  func url(_ path: String) -> URL {
    URL(string: "http://127.0.0.1:\(port)\(path)")!
  }

  func request(_ method: String, _ path: String, headers: [String: String] = [:], body: Data? = nil) -> TestResponse {
    var request = URLRequest(url: url(path), timeoutInterval: 5)
    request.httpMethod = method
    request.httpBody = body
    headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
    let semaphore = DispatchSemaphore(value: 0)
    var result: TestResponse?
    URLSession.shared.dataTask(with: request) { data, response, _ in
      if let response = response as? HTTPURLResponse {
        result = TestResponse(status: response.statusCode, headers: response.allHeaderFields, body: data ?? Data())
      }
      semaphore.signal()
    }.resume()
    guard semaphore.wait(timeout: .now() + 6) == .success, let result else { return TestResponse(status: 0, headers: [:], body: Data()) }
    return result
  }

  func stop() {
    let stopped = DispatchSemaphore(value: 0)
    server.stop { stopped.signal() }
    _ = stopped.wait(timeout: .now() + 3)
  }
}

enum TestFailure: Error {
  case failed(String)
}

func check(_ condition: @autoclosure () -> Bool, _ name: String) {
  guard condition() else {
    fputs("FAIL \(name)\n", stderr)
    exit(1)
  }
}

func run(_ name: String, _ body: () throws -> Void) {
  do {
    try body()
    print("PASS \(name)")
  } catch {
    fputs("FAIL \(name): \(error)\n", stderr)
    exit(1)
  }
}

func json(_ response: TestResponse) -> [String: Any]? {
  (try? JSONSerialization.jsonObject(with: response.body)) as? [String: Any]
}

func header(_ name: String, _ response: TestResponse) -> String? {
  response.headers.first { String(describing: $0.key).caseInsensitiveCompare(name) == .orderedSame }.map { String(describing: $0.value) }
}

func rawRequest(_ port: UInt16, _ head: String, body: (() -> Data)? = nil) -> String {
  let connection = NWConnection(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!, using: .tcp)
  let queue = DispatchQueue(label: "transfer.test.raw")
  let ready = DispatchSemaphore(value: 0)
  var output = ""
  connection.stateUpdateHandler = { state in
    if case .ready = state { ready.signal() }
  }
  connection.start(queue: queue)
  guard ready.wait(timeout: .now() + 3) == .success else { return output }
  let sent = DispatchSemaphore(value: 0)
  connection.send(content: Data(head.utf8), completion: .contentProcessed { _ in sent.signal() })
  _ = sent.wait(timeout: .now() + 2)
  if let body { connection.send(content: body(), completion: .idempotent) }
  let received = DispatchSemaphore(value: 0)
  connection.receive(minimumIncompleteLength: 1, maximumLength: 4096) { data, _, _, _ in
    output = String(decoding: data ?? Data(), as: UTF8.self)
    received.signal()
  }
  _ = received.wait(timeout: .now() + 2)
  connection.cancel()
  return output
}

let fixture = try TransferFixture()
let auth = ["Authorization": "Bearer \(fixture.token)"]
let origin = "https://editor.trimo.app"

run("fallback page is served without pairing") {
  let page = fixture.request("GET", "/")
  check(page.status == 200 && String(decoding: page.body, as: UTF8.self) == "<html>fallback</html>", "fallback page")
}

run("oversized JSON is rejected before reading the body or checking the RPC name") {
  let headers = "Host: 127.0.0.1:\(fixture.port)\r\nAuthorization: Bearer \(fixture.token)\r\n"
  for (path, limit) in [("/v1/pair", TransferServer.pairBodyLimit), ("/v1/rpc/", TransferServer.rpcBodyLimit)] {
    let head = "POST \(path) HTTP/1.1\r\n\(headers)Content-Length: \(limit + 1)\r\n\r\n"
    check(rawRequest(fixture.port, head).hasPrefix("HTTP/1.1 413"), "body limit for \(path)")
  }
}

run("pairing returns token and rejects a wrong secret") {
  let good = fixture.request("POST", "/v1/pair", body: Data("{\"secret\":\"ABC123\"}".utf8))
  check(good.status == 200 && json(good)?["token"] as? String == fixture.token, "pair succeeds")
  let wrong = fixture.request("POST", "/v1/pair", body: Data("{\"secret\":\"NOPE00\"}".utf8))
  check(wrong.status == 403 && json(wrong)?["error"] as? String == "secret", "pair rejects secret")
}

run("pairing locks after configured misses and reports once") {
  let first = fixture.request("POST", "/v1/pair", body: Data("{\"secret\":\"NOPE00\"}".utf8))
  let second = fixture.request("POST", "/v1/pair", body: Data("{\"secret\":\"NOPE00\"}".utf8))
  let locked = fixture.request("POST", "/v1/pair", body: Data("{\"secret\":\"ABC123\"}".utf8))
  fixture.lock.lock()
  let count = fixture.lockCount
  fixture.lock.unlock()
  check(first.status == 403 && second.status == 403 && locked.status == 429 && count == 1, "pair lock status and callback")
}

run("pairing stays locked when a pending body completes") {
  let pending = try TransferFixture()
  defer { pending.stop() }
  let body = Data("{\"secret\":\"ABC123\"}".utf8)
  let head = "POST /v1/pair HTTP/1.1\r\nHost: 127.0.0.1:\(pending.port)\r\nContent-Length: \(body.count)\r\n\r\n{"
  let reply = rawRequest(pending.port, head) {
    let deadline = Date().addingTimeInterval(2)
    while !pending.server.queue.sync(execute: { pending.server.clients.values.contains { !$0.jsonBody.isEmpty } }) {
      check(Date() < deadline, "server started reading the pending body")
      usleep(1000)
    }
    for _ in 0..<3 {
      check(pending.request("POST", "/v1/pair", body: Data("{}".utf8)).status == 403, "failed pairing")
    }
    return Data(body.dropFirst())
  }
  check(reply.hasPrefix("HTTP/1.1 429"), "pending pairing rejected")
}

run("auth, query token, and host checks") {
  let none = fixture.request("GET", "/v1/files/offer%2Fproject.json")
  let wrong = fixture.request("GET", "/v1/files/offer%2Fproject.json", headers: ["Authorization": "Bearer wrong"])
  let query = fixture.request("GET", "/v1/files/missing?t=\(fixture.token)")
  check(none.status == 401 && wrong.status == 401 && query.status == 404, "authorization statuses")
  check(rawRequest(fixture.port, "GET / HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n").contains("403 Forbidden"), "host rejected")
}

run("CORS reflection and preflight") {
  let allowed = fixture.request("OPTIONS", "/v1/files/x", headers: ["Origin": origin, "Access-Control-Request-Private-Network": "true"])
  let denied = fixture.request("OPTIONS", "/v1/files/x", headers: ["Origin": "https://other.example"])
  check(allowed.status == 204 && header("Access-Control-Allow-Origin", allowed) == origin, "allowed origin")
  check(header("Access-Control-Allow-Private-Network", allowed) == "true" && header("Access-Control-Allow-Origin", denied) == nil, "preflight/denied origin")
}

let downloadURL = fixture.directory.appendingPathComponent("download.bin")
try Data((0..<100).map { UInt8($0) }).write(to: downloadURL)
fixture.server.serveFile(key: "offer/media/test.bin", uri: downloadURL.absoluteString, contentType: "application/octet-stream", downloadName: "clip.bin")

run("full and ranged downloads") {
  let full = fixture.request("GET", "/v1/files/offer/media/test.bin", headers: auth)
  let bounded = fixture.request("GET", "/v1/files/offer/media/test.bin", headers: auth.merging(["Range": "bytes=10-19"]) { _, new in new })
  let open = fixture.request("GET", "/v1/files/offer/media/test.bin", headers: auth.merging(["Range": "bytes=10-"]) { _, new in new })
  let invalid = fixture.request("GET", "/v1/files/offer/media/test.bin", headers: auth.merging(["Range": "bytes=100-"]) { _, new in new })
  check(full.status == 200 && full.body.count == 100, "full download")
  check(bounded.status == 206 && bounded.body.count == 10 && header("Content-Range", bounded) == "bytes 10-19/100", "bounded range")
  check(open.status == 206 && open.body.count == 90, "open range")
  check(invalid.status == 416 && header("Content-Range", invalid) == "bytes */100", "unsatisfiable range")
}

let uploadURL = fixture.directory.appendingPathComponent("uploads/file.bin")
fixture.server.acceptFile(key: "incoming/id/media/file.bin", uri: uploadURL.absoluteString, bytes: 5)

run("uploads append, resume, conflict drain, and size limit") {
  let initial = fixture.request("PUT", "/v1/files/incoming/id/media/file.bin?offset=0", headers: auth, body: Data("abc".utf8))
  let resume = fixture.request("PUT", "/v1/files/incoming/id/media/file.bin?offset=3", headers: auth, body: Data("de".utf8))
  let conflict = fixture.request("PUT", "/v1/files/incoming/id/media/file.bin?offset=0", headers: auth, body: Data(repeating: 7, count: 300_000))
  let oversized = fixture.request("PUT", "/v1/files/incoming/id/media/file.bin?offset=5", headers: auth, body: Data("x".utf8))
  check(initial.status == 200 && json(initial)?["received"] as? Int == 3, "initial append")
  check(resume.status == 200 && json(resume)?["received"] as? Int == 5, "resume append")
  check(conflict.status == 409 && json(conflict)?["received"] as? Int == 5, "conflict body drained")
  check(oversized.status == 413, "declared size enforced")
  check((try? Data(contentsOf: uploadURL)) == Data("abcde".utf8), "uploaded bytes preserved")
}

run("RPC responds and times out") {
  let reply = fixture.request("POST", "/v1/rpc/echo", headers: auth, body: Data("{}".utf8))
  let timeout = fixture.request("POST", "/v1/rpc/timeout", headers: auth, body: Data("{}".utf8))
  check(reply.status == 200 && json(reply)?["ok"] as? Bool == true, "rpc reply")
  check(timeout.status == 504, "rpc timeout")
}

run("stop closes listener") {
  fixture.stop()
  check(fixture.request("GET", "/").status == 0, "stopped listener rejects connections")
  let next = try TransferFixture()
  check(next.request("GET", "/").status == 200, "replacement listener serves requests")
  next.stop()
}
