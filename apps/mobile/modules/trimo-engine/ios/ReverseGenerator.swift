import AVFoundation

enum ReverseError: Error {
  case invalidKey
  case noVideoTrack
  case emptyRange
  case cannotRead
  case cannotWrite
}

enum ReverseGenerator {
  private static let maxLongSide: CGFloat = 1920
  private static let keyFrameInterval = 8
  private static let fullHDBitRate = 12_000_000.0
  private static let chunk = CMTime(value: 1, timescale: 2)
  private static let backpressure: UInt64 = 5_000_000

  private struct Frame {
    let time: CMTime
    let buffer: CVPixelBuffer
  }

  static func create(
    uri: String,
    inUs: Double,
    outUs: Double,
    key: String,
    outputUri: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> String {
    guard ProxyGenerator.isSafeFileName(key) else { throw ReverseError.invalidKey }
    let target = resolveMediaURL(outputUri)
    if ProxyGenerator.fileSize(target) > 0 {
      return outputUri
    }
    let directory = target.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let temporary = directory.appendingPathComponent(".\(key)-\(UUID().uuidString).mp4")
    do {
      let range = CMTimeRange(start: cmTime(us: inUs), end: cmTime(us: outUs))
      try await reverse(resolveMediaURL(uri), range: range, to: temporary, onProgress: onProgress)
      if FileManager.default.fileExists(atPath: target.path) {
        try FileManager.default.removeItem(at: target)
      }
      try FileManager.default.moveItem(at: temporary, to: target)
    } catch {
      try? FileManager.default.removeItem(at: temporary)
      throw error
    }
    onProgress(1)
    return outputUri
  }

  private static func reverse(
    _ source: URL,
    range requested: CMTimeRange,
    to destination: URL,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let asset = AVURLAsset(url: source, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    guard let track = try await asset.loadTracks(withMediaType: .video).first else {
      throw ReverseError.noVideoTrack
    }
    let (naturalSize, preferredTransform, frameRate) = try await track.load(
      .naturalSize, .preferredTransform, .nominalFrameRate
    )
    let range = try await requested.intersection(track.load(.timeRange))
    guard range.duration > .zero else { throw ReverseError.emptyRange }

    let scale = min(1, maxLongSide / max(naturalSize.width, naturalSize.height, 1))
    let size = CGSize(width: evenDimension(naturalSize.width * scale), height: evenDimension(naturalSize.height * scale))
    let writer = try AVAssetWriter(outputURL: destination, fileType: .mp4)
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: Int(size.width),
      AVVideoHeightKey: Int(size.height),
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: max(2_000_000, Int(fullHDBitRate * size.width * size.height / (1920 * 1080))),
        AVVideoMaxKeyFrameIntervalKey: keyFrameInterval,
        AVVideoAllowFrameReorderingKey: false,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoExpectedSourceFrameRateKey: frameRate > 0 ? frameRate : 30,
      ],
    ])
    input.expectsMediaDataInRealTime = false
    input.transform = ProxyGenerator.normalizedTransform(preferredTransform, size: size)
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: nil)
    guard writer.canAdd(input) else { throw ReverseError.cannotWrite }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? ReverseError.cannotWrite }
    writer.startSession(atSourceTime: .zero)

    do {
      var chunkEnd = range.end
      var anchor: CMTime?
      while chunkEnd > range.start {
        try Task.checkCancellation()
        let candidate = chunkEnd - chunk
        let chunkStart = candidate > range.start ? candidate : range.start
        let frames = try readFrames(asset, track: track, in: CMTimeRange(start: chunkStart, end: chunkEnd), size: size)
        for frame in frames.reversed() {
          let origin = anchor ?? frame.time
          anchor = origin
          while !input.isReadyForMoreMediaData {
            guard writer.status == .writing else { throw writer.error ?? ReverseError.cannotWrite }
            try await Task.sleep(nanoseconds: backpressure)
          }
          guard adaptor.append(frame.buffer, withPresentationTime: origin - frame.time) else {
            throw writer.error ?? ReverseError.cannotWrite
          }
        }
        onProgress(0.99 * (range.end - chunkStart).seconds / range.duration.seconds)
        chunkEnd = chunkStart
      }
    } catch {
      writer.cancelWriting()
      throw error
    }
    input.markAsFinished()
    await writer.finishWriting()
    guard writer.status == .completed else { throw writer.error ?? ReverseError.cannotWrite }
  }

  private static func readFrames(
    _ asset: AVAsset,
    track: AVAssetTrack,
    in range: CMTimeRange,
    size: CGSize
  ) throws -> [Frame] {
    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = range
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      kCVPixelBufferWidthKey as String: Int(size.width),
      kCVPixelBufferHeightKey as String: Int(size.height),
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw ReverseError.cannotRead }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? ReverseError.cannotRead }
    var frames: [Frame] = []
    while let sample = output.copyNextSampleBuffer() {
      let time = CMSampleBufferGetPresentationTimeStamp(sample)
      guard time >= range.start, time < range.end, let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
      frames.append(Frame(time: time, buffer: buffer))
    }
    if reader.status == .failed {
      throw reader.error ?? ReverseError.cannotRead
    }
    return frames.sorted { $0.time < $1.time }
  }
}
