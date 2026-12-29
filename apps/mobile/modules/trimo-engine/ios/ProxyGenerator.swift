import AVFoundation
import QuartzCore

enum ProxyError: Error {
  case invalidAssetId
  case noVideoTrack
  case cannotRead
  case cannotWrite
}

enum ProxyGenerator {
  private static let maxLongSide: CGFloat = 1280
  private static let videoBitRate = 3_000_000
  private static let keyFrameInterval = 8
  private static let audioSampleRate = 44_100
  private static let audioChannels = 2
  private static let audioBitRate = 128_000

  static func create(
    uri: String,
    assetId: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> String {
    guard isSafeFileName(assetId) else { throw ProxyError.invalidAssetId }
    let directory = try proxiesDirectory()
    let target = directory.appendingPathComponent("\(assetId).mp4")
    if fileSize(target) > 0 {
      return target.absoluteString
    }

    try await publish(to: target) { temporary in
      let source = await openMediaURL(uri)
      do {
        try await transcode(from: source, to: temporary, onProgress: onProgress)
      } catch let failure as AVError where failure.code == .invalidSampleCursor {
        try Task.checkCancellation()
        try? FileManager.default.removeItem(at: temporary)
        guard let session = AVAssetExportSession(asset: AVURLAsset(url: source), presetName: AVAssetExportPreset1280x720),
              session.supportedFileTypes.contains(.mp4) else { throw failure }
        session.outputURL = temporary
        session.outputFileType = .mp4
        await session.export()
        try Task.checkCancellation()
        guard session.status == .completed else { throw session.error ?? failure }
      }
    }
    onProgress(1)
    return target.absoluteString
  }

  static func publish<T>(to target: URL, _ write: (URL) async throws -> T) async throws -> T {
    let directory = target.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let temporary = directory.appendingPathComponent(".\(UUID().uuidString).\(target.pathExtension)")
    do {
      let result = try await write(temporary)
      if FileManager.default.fileExists(atPath: target.path) {
        try FileManager.default.removeItem(at: target)
      }
      try FileManager.default.moveItem(at: temporary, to: target)
      return result
    } catch {
      try? FileManager.default.removeItem(at: temporary)
      throw error
    }
  }

  static func h264Input(size: CGSize, bitRate: Int, frameRate: Float) -> AVAssetWriterInput {
    let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: Int(size.width),
      AVVideoHeightKey: Int(size.height),
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitRate,
        AVVideoMaxKeyFrameIntervalKey: keyFrameInterval,
        AVVideoAllowFrameReorderingKey: false,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoExpectedSourceFrameRateKey: frameRate > 0 ? frameRate : 30,
      ],
    ])
    videoInput.expectsMediaDataInRealTime = false
    return videoInput
  }

  private static func transcode(
    from source: URL,
    to destination: URL,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let asset = AVURLAsset(url: source)
    guard let videoTrack = try await asset.loadTracks(withMediaType: .video).first else {
      throw ProxyError.noVideoTrack
    }
    let audioTrack = try await asset.loadTracks(withMediaType: .audio).first
    let (naturalSize, preferredTransform, frameRate) = try await videoTrack.load(
      .naturalSize, .preferredTransform, .nominalFrameRate
    )
    let durationSeconds = try await asset.load(.duration).seconds
    try Task.checkCancellation()

    let scale = min(1, maxLongSide / max(naturalSize.width, naturalSize.height, 1))
    let size = CGSize(width: evenDimension(naturalSize.width * scale), height: evenDimension(naturalSize.height * scale))

    let reader = try AVAssetReader(asset: asset)
    let writer = try AVAssetWriter(outputURL: destination, fileType: .mp4)

    let videoOutput = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      kCVPixelBufferWidthKey as String: Int(size.width),
      kCVPixelBufferHeightKey as String: Int(size.height),
    ])
    videoOutput.alwaysCopiesSampleData = false
    let videoInput = h264Input(size: size, bitRate: videoBitRate, frameRate: frameRate)
    videoInput.transform = normalizedTransform(preferredTransform, size: size)

    var lanes = try [Lane(
      reader: reader, writer: writer, output: videoOutput, input: videoInput,
      label: "trimo.proxy.video", qos: .userInitiated, progress: (durationSeconds, onProgress)
    )]

    if let audioTrack {
      let audioOutput = AVAssetReaderTrackOutput(track: audioTrack, outputSettings: AudioLoudness.pcmSettings(rate: audioSampleRate))
      audioOutput.alwaysCopiesSampleData = false
      let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
        AVFormatIDKey: kAudioFormatMPEG4AAC,
        AVSampleRateKey: audioSampleRate,
        AVNumberOfChannelsKey: audioChannels,
        AVEncoderBitRateKey: audioBitRate,
      ])
      audioInput.expectsMediaDataInRealTime = false
      lanes.append(try Lane(
        reader: reader, writer: writer, output: audioOutput, input: audioInput,
        label: "trimo.proxy.audio", qos: .userInitiated, progress: nil
      ))
    }

    guard reader.startReading() else { throw reader.error ?? ProxyError.cannotRead }
    guard writer.startWriting() else {
      reader.cancelReading()
      throw writer.error ?? ProxyError.cannotWrite
    }
    writer.startSession(atSourceTime: .zero)

    try await withTaskCancellationHandler {
      try await pump(lanes, reader: reader, writer: writer)
    } onCancel: {
      reader.cancelReading()
    }
  }

  static func pump(_ lanes: [Lane], reader: AVAssetReader, writer: AVAssetWriter) async throws {
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
      let group = DispatchGroup()
      for lane in lanes {
        group.enter()
        lane.start { group.leave() }
      }
      group.notify(queue: .global(qos: .utility)) {
        if writer.status == .failed {
          reader.cancelReading()
          continuation.resume(throwing: writer.error ?? ProxyError.cannotWrite)
          return
        }
        guard reader.status == .completed else {
          writer.cancelWriting()
          continuation.resume(throwing: reader.error ?? CancellationError())
          return
        }
        writer.finishWriting {
          guard writer.status == .completed else {
            continuation.resume(throwing: writer.error ?? ProxyError.cannotWrite)
            return
          }
          continuation.resume()
        }
      }
    }
  }

  static func normalizedTransform(_ transform: CGAffineTransform, size: CGSize) -> CGAffineTransform {
    let rotation = CGAffineTransform(a: transform.a, b: transform.b, c: transform.c, d: transform.d, tx: 0, ty: 0)
    let bounds = CGRect(origin: .zero, size: size).applying(rotation)
    return rotation.concatenating(CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY))
  }

  static func isSafeFileName(_ name: String) -> Bool {
    !name.isEmpty && name.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }
  }

  static func fileSize(_ url: URL) -> Int {
    ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.intValue ?? 0
  }

  private static func proxiesDirectory() throws -> URL {
    let documents = try FileManager.default.url(
      for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true
    )
    var directory = documents.appendingPathComponent("proxies", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? directory.setResourceValues(values)
    return directory
  }
}

final class Lane: @unchecked Sendable {
  private static let progressInterval: CFTimeInterval = 0.1

  private let reader: AVAssetReader
  private let output: AVAssetReaderOutput
  private let input: AVAssetWriterInput
  private let queue: DispatchQueue
  private let progress: (durationSeconds: Double, report: @Sendable (Double) -> Void)?
  private let transform: ((CMSampleBuffer) -> CMSampleBuffer?)?
  private var finished = false
  private var lastProgressTime: CFTimeInterval = 0

  init(
    reader: AVAssetReader,
    writer: AVAssetWriter,
    output: AVAssetReaderOutput,
    input: AVAssetWriterInput,
    label: String,
    qos: DispatchQoS = .utility,
    progress: (durationSeconds: Double, report: @Sendable (Double) -> Void)?,
    transform: ((CMSampleBuffer) -> CMSampleBuffer?)? = nil
  ) throws {
    guard reader.canAdd(output) else { throw ProxyError.cannotRead }
    guard writer.canAdd(input) else { throw ProxyError.cannotWrite }
    reader.add(output)
    writer.add(input)
    self.reader = reader
    self.output = output
    self.input = input
    self.queue = DispatchQueue(label: label, qos: qos)
    self.progress = progress
    self.transform = transform
  }

  func start(onFinish: @escaping () -> Void) {
    input.requestMediaDataWhenReady(on: queue) { [self] in
      guard !finished else { return }
      while input.isReadyForMoreMediaData {
        guard let raw = output.copyNextSampleBuffer() else {
          finish(onFinish)
          return
        }
        var buffer = raw
        if let transform {
          guard let transformed = transform(raw) else {
            reader.cancelReading()
            finish(onFinish)
            return
          }
          buffer = transformed
        }
        guard input.append(buffer) else {
          reader.cancelReading()
          finish(onFinish)
          return
        }
        report(CMSampleBufferGetPresentationTimeStamp(buffer))
      }
    }
  }

  private func finish(_ onFinish: () -> Void) {
    finished = true
    input.markAsFinished()
    onFinish()
  }

  private func report(_ time: CMTime) {
    guard let progress, progress.durationSeconds > 0, time.isNumeric else { return }
    let now = CACurrentMediaTime()
    guard now - lastProgressTime >= Self.progressInterval else { return }
    lastProgressTime = now
    progress.report(min(max(time.seconds / progress.durationSeconds, 0), 1))
  }
}
