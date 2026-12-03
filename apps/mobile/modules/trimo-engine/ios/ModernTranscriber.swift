#if compiler(>=6.2)
import AVFoundation
import Speech

@available(iOS 26.0, *)
enum ModernTranscriber {
  static func supportedLocale(_ locale: Locale) async -> Locale? {
    guard await SpeechTranscriber.isAvailable else { return nil }
    return await SpeechTranscriber.supportedLocale(equivalentTo: locale)
  }

  static func locales() async -> (installed: [String], downloadable: [String])? {
    guard await SpeechTranscriber.isAvailable else { return nil }
    let installed = Set(await SpeechTranscriber.installedLocales.map { $0.identifier(.bcp47) })
    let supported = await SpeechTranscriber.supportedLocales.map { $0.identifier(.bcp47) }
    return (installed.sorted(), supported.filter { !installed.contains($0) }.sorted())
  }

  static func download(locale: Locale) async throws {
    guard let supported = await supportedLocale(locale) else { throw CaptionError.language }
    try await install(SpeechTranscriber(locale: supported, preset: .transcription))
  }

  static func transcribe(
    sources: [CaptionSource],
    locale: Locale,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [CaptionSegment] {
    let totalUs = max(1, sources.reduce(0) { $0 + max(0, $1.outUs - $1.inUs) })
    var doneUs = 0.0
    var segments: [CaptionSegment] = []
    for source in sources {
      segments += try await transcribe(source, locale: locale) { chunkUs in
        doneUs += chunkUs
        onProgress(min(1, doneUs / totalUs))
      }
    }
    return segments
  }

  private static func transcribe(
    _ source: CaptionSource,
    locale: Locale,
    onChunk: (Double) -> Void
  ) async throws -> [CaptionSegment] {
    let transcriber = SpeechTranscriber(
      locale: locale,
      transcriptionOptions: [],
      reportingOptions: [],
      attributeOptions: [.audioTimeRange]
    )
    try await install(transcriber)
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
      throw CaptionError.unavailable
    }
    let converter = try SpeechFormatConverter(to: format)
    let analyzer = SpeechAnalyzer(modules: [transcriber], options: nil)
    let (inputs, feed) = AsyncStream.makeStream(of: AnalyzerInput.self)
    let offsetUs = source.offsetUs
    let results = Task { try await collect(transcriber, offsetUs: offsetUs) }
    do {
      try await analyzer.start(inputSequence: inputs)
      try await SpeechAudio.read(uri: source.uri, inUs: source.inUs, outUs: source.outUs, maxChunkSeconds: 5) { chunk in
        if let buffer = try converter.convert(chunk) { feed.yield(AnalyzerInput(buffer: buffer)) }
        onChunk(chunk.durationUs)
      }
      feed.finish()
      try await analyzer.finalizeAndFinishThroughEndOfInput()
    } catch {
      feed.finish()
      await analyzer.cancelAndFinishNow()
      results.cancel()
      throw error
    }
    return try await results.value
  }

  private static func collect(_ transcriber: SpeechTranscriber, offsetUs: Double) async throws -> [CaptionSegment] {
    var segments: [CaptionSegment] = []
    for try await result in transcriber.results {
      let text = String(result.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !text.isEmpty else { continue }
      let words = result.text.runs.compactMap { run -> CaptionWord? in
        let word = String(result.text[run.range].characters).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !word.isEmpty, let range = run[AttributeScopes.SpeechAttributes.TimeRangeAttribute.self] else { return nil }
        return CaptionWord(
          text: word,
          startUs: offsetUs + range.start.seconds * 1_000_000,
          endUs: offsetUs + range.end.seconds * 1_000_000
        )
      }
      segments.append(CaptionSegment(
        text: text,
        startUs: offsetUs + result.range.start.seconds * 1_000_000,
        endUs: offsetUs + result.range.end.seconds * 1_000_000,
        words: words
      ))
    }
    return segments
  }

  private static func install(_ transcriber: SpeechTranscriber) async throws {
    guard let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) else { return }
    try await request.downloadAndInstall()
  }
}

@available(iOS 26.0, *)
private final class SpeechFormatConverter {
  private let source: AVAudioFormat
  private let target: AVAudioFormat
  private let converter: AVAudioConverter?

  init(to target: AVAudioFormat) throws {
    guard let source = AVAudioFormat(standardFormatWithSampleRate: speechSampleRate, channels: 1) else {
      throw CaptionError.failed
    }
    self.source = source
    self.target = target
    converter = source == target ? nil : AVAudioConverter(from: source, to: target)
  }

  func convert(_ chunk: SpeechChunk) throws -> AVAudioPCMBuffer? {
    guard let input = chunk.pcmBuffer() else { return nil }
    guard let converter else { return input }
    let capacity = AVAudioFrameCount(Double(input.frameLength) * target.sampleRate / source.sampleRate) + 1
    guard let output = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { return nil }
    var consumed = false
    var error: NSError?
    let status = converter.convert(to: output, error: &error) { _, inputStatus in
      if consumed {
        inputStatus.pointee = .noDataNow
        return nil
      }
      consumed = true
      inputStatus.pointee = .haveData
      return input
    }
    if status == .error { throw error ?? CaptionError.failed }
    return output
  }
}
#endif
