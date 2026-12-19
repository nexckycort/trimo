import AVFoundation
import ExpoModulesCore
import Speech

struct CaptionSource: Record {
  @Field var uri: String = ""
  @Field var inUs: Double = 0
  @Field var outUs: Double = 0
  @Field var offsetUs: Double = 0
}

struct TranscribeOptions: Record {
  @Field var exactWordEnds: Bool = false
}

struct CaptionWord {
  let text: String
  let startUs: Double
  let endUs: Double
}

struct CaptionSegment {
  let text: String
  let startUs: Double
  let endUs: Double
  let words: [CaptionWord]

  var dictionary: [String: Any] {
    [
      "text": text,
      "startUs": startUs,
      "endUs": endUs,
      "words": words.map { ["text": $0.text, "startUs": $0.startUs, "endUs": $0.endUs] },
    ]
  }
}

@MainActor
final class CaptionTranscriber {
  private var task: Task<[CaptionSegment], Error>?

  func transcribe(
    sources: [CaptionSource],
    locale: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [[String: Any]] {
    guard task == nil else { throw CaptionError.busy }
    let task = Task { try await Self.run(sources: sources, locale: Locale(identifier: locale), onProgress: onProgress) }
    self.task = task
    defer { self.task = nil }
    return try await task.value.map(\.dictionary)
  }

  func cancel() {
    task?.cancel()
  }

  nonisolated static func requestPermission() async -> Bool {
    if SFSpeechRecognizer.authorizationStatus() == .authorized { return true }
    return await withCheckedContinuation { continuation in
      SFSpeechRecognizer.requestAuthorization { status in
        continuation.resume(returning: status == .authorized)
      }
    }
  }

  nonisolated static func locales() async -> [String: Any] {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *), let locales = await ModernTranscriber.locales() {
      return ["available": true, "installed": locales.installed, "downloadable": locales.downloadable]
    }
    #endif
    let onDevice = SFSpeechRecognizer.supportedLocales()
      .filter { SFSpeechRecognizer(locale: $0)?.supportsOnDeviceRecognition == true }
      .map { $0.identifier(.bcp47) }
      .sorted()
    return ["available": !onDevice.isEmpty, "installed": onDevice, "downloadable": [String]()]
  }

  nonisolated static func download(locale: String) async throws {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      try await ModernTranscriber.download(locale: Locale(identifier: locale))
    }
    #endif
  }

  nonisolated private static func run(
    sources: [CaptionSource],
    locale: Locale,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [CaptionSegment] {
    guard await requestPermission() else { throw CaptionError.permission }
    #if compiler(>=6.2)
    if #available(iOS 26.0, *), let supported = await ModernTranscriber.supportedLocale(locale) {
      return try await ModernTranscriber.transcribe(sources: sources, locale: supported, onProgress: onProgress)
    }
    #endif
    guard let recognizer = SFSpeechRecognizer(locale: locale) else { throw CaptionError.language }
    guard recognizer.supportsOnDeviceRecognition else { throw CaptionError.language }
    guard recognizer.isAvailable else { throw CaptionError.unavailable }

    let totalUs = max(1, sources.reduce(0) { $0 + max(0, $1.outUs - $1.inUs) })
    var doneUs = 0.0
    var segments: [CaptionSegment] = []
    for source in sources {
      try await SpeechAudio.read(uri: source.uri, inUs: source.inUs, outUs: source.outUs, maxChunkSeconds: maxChunkSeconds) { chunk in
        if !chunk.isSilent, let segment = try await recognize(chunk, with: recognizer, offsetUs: source.offsetUs) {
          segments.append(segment)
        }
        doneUs += chunk.durationUs
        onProgress(min(1, doneUs / totalUs))
      }
    }
    return segments
  }

  nonisolated private static func recognize(
    _ chunk: SpeechChunk,
    with recognizer: SFSpeechRecognizer,
    offsetUs: Double
  ) async throws -> CaptionSegment? {
    guard let buffer = chunk.pcmBuffer() else { return nil }
    let request = SFSpeechAudioBufferRecognitionRequest()
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = false
    request.addsPunctuation = true
    request.taskHint = .dictation
    request.append(buffer)
    request.endAudio()

    let session = RecognitionSession()
    let transcription = try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<SFTranscription?, Error>) in
        session.start(continuation, task: recognizer.recognitionTask(with: request) { result, error in
          if let result, result.isFinal { return session.finish(.success(result.bestTranscription)) }
          guard let error else { return }
          session.finish(isNoSpeech(error) ? .success(nil) : .failure(error))
        })
      }
    } onCancel: {
      session.cancel()
    }
    try Task.checkCancellation()
    guard let transcription, !transcription.formattedString.isEmpty else { return nil }

    let startUs = offsetUs + chunk.startUs
    let words = transcription.segments.map { segment in
      CaptionWord(
        text: segment.substring,
        startUs: startUs + segment.timestamp * 1_000_000,
        endUs: startUs + (segment.timestamp + segment.duration) * 1_000_000
      )
    }
    return CaptionSegment(
      text: transcription.formattedString,
      startUs: words.first?.startUs ?? startUs,
      endUs: words.last?.endUs ?? startUs + chunk.durationUs,
      words: words
    )
  }

  nonisolated private static func isNoSpeech(_ error: Error) -> Bool {
    let error = error as NSError
    return error.domain == "kAFAssistantErrorDomain" && error.code == 1110
  }
}

// On-device SFSpeech requests stop listening after about a minute of audio.
private let maxChunkSeconds = 50.0

private final class RecognitionSession: @unchecked Sendable {
  private let lock = NSLock()
  private var continuation: CheckedContinuation<SFTranscription?, Error>?
  private var early: Result<SFTranscription?, Error>?
  private var task: SFSpeechRecognitionTask?
  private var cancelled = false

  func start(_ continuation: CheckedContinuation<SFTranscription?, Error>, task: SFSpeechRecognitionTask) {
    lock.lock()
    self.task = task
    let early = early
    let cancelled = cancelled
    if early == nil { self.continuation = continuation }
    lock.unlock()
    if let early {
      if cancelled { task.cancel() }
      return continuation.resume(with: early)
    }
    if cancelled { cancel() }
  }

  func finish(_ result: Result<SFTranscription?, Error>) {
    lock.lock()
    let continuation = continuation
    self.continuation = nil
    if continuation == nil, task == nil, early == nil { early = result }
    lock.unlock()
    continuation?.resume(with: result)
  }

  func cancel() {
    lock.lock()
    cancelled = true
    let task = task
    lock.unlock()
    task?.cancel()
    finish(.failure(CancellationError()))
  }
}
