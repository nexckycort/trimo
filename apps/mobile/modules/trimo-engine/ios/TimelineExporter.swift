import AVFoundation
import ExpoModulesCore
import Photos
import UIKit

struct ExportOptions: Record {
  @Field var width: Int = 0
  @Field var height: Int = 0
  @Field var fps: Int = 30
  @Field var videoBitrate: Int = 0
  @Field var audioBitrate: Int = 128_000
  @Field var videoCodec: String = "h264"
  @Field var audioOnly: Bool = false
  @Field var audioContainer: String = "m4a"
  @Field var gainDb: Double = 0
  @Field var allowFileFallback: Bool = false
  @Field var gif: Bool = false
  @Field var gifDelays: [Int] = []
}

enum TimelineExportError: Error {
  case busy
  case empty
  case invalidSize
  case photosDenied
  case cannotSave
  case noAudio
  case unreadableMedia
}

@MainActor
final class TimelineExporter {
  private static let audioSampleRate = 44_100
  private static let wavSampleRate = 48_000

  private let builder = TimelineCompositionBuilder()
  private var cancelRunning: (() -> Void)?

  func export(
    timelineJson: String,
    options: ExportOptions,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: String] {
    try await exclusive { try await self.run(timelineJson: timelineJson, options: options, onProgress: onProgress) }
  }

  func measureLoudness(
    timelineJson: String,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: Any] {
    try await exclusive {
      let built = try await self.builder.build(try Timeline.decode(timelineJson))
      let reading = try await AudioLoudness.measure(composition: built.composition, audioMix: built.audioMix, onProgress: onProgress)
      return reading.values
    }
  }

  func cancel() {
    cancelRunning?()
  }

  private func exclusive<T>(_ work: @escaping () async throws -> T) async throws -> T {
    guard cancelRunning == nil else { throw TimelineExportError.busy }
    let task = Task { try await work() }
    cancelRunning = { task.cancel() }
    UIApplication.shared.isIdleTimerDisabled = true
    defer {
      cancelRunning = nil
      UIApplication.shared.isIdleTimerDisabled = false
    }
    return try await task.value
  }

  private func buildForExport(_ timeline: Timeline) async throws -> BuiltTimeline {
    let built = try await builder.build(timeline)
    guard built.unreadable.isEmpty else { throw TimelineExportError.unreadableMedia }
    return built
  }

  private func run(
    timelineJson: String,
    options: ExportOptions,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: String] {
    if options.audioOnly {
      return try await runAudioOnly(timelineJson: timelineJson, options: options, onProgress: onProgress)
    }
    guard options.width > 0, options.height > 0 else { throw TimelineExportError.invalidSize }
    let timeline = try Timeline.decode(timelineJson)
    let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
    guard status == .authorized || status == .limited else { throw TimelineExportError.photosDenied }

    try await builder.prepareVisualExport(timeline)
    let built = try await buildForExport(timeline)
    let renderSize = CGSize(width: evenDimension(CGFloat(options.width)), height: evenDimension(CGFloat(options.height)))
    guard let videoComposition = built.videoComposition(renderSize: renderSize)?.mutableCopy() as? AVMutableVideoComposition else {
      throw TimelineExportError.empty
    }
    videoComposition.frameDuration = CMTime(value: 1, timescale: CMTimeScale(max(options.fps, 1)))
    if options.gif {
      return try await GifExporter.run(
        composition: built.composition,
        videoComposition: videoComposition,
        options: options,
        onProgress: onProgress
      )
    }

    let output = try Self.outputURL(fileExtension: "mp4")
    onProgress(0)
    do {
      try await Self.write(
        built.composition,
        videoComposition: videoComposition,
        audioMix: built.audioMix,
        options: options,
        to: output,
        onProgress: onProgress
      )
      try Task.checkCancellation()
      let identifier: String
      do {
        identifier = try await Self.saveToPhotos(output)
      } catch {
        try Task.checkCancellation()
        guard options.allowFileFallback,
              let tracks = try? await AVURLAsset(url: output).loadTracks(withMediaType: .video),
              !tracks.isEmpty else { throw error }
        onProgress(1)
        return ["uri": output.absoluteString, "fileUri": output.absoluteString, "destination": "temporary"]
      }
      onProgress(1)
      return ["uri": "ph://\(identifier)", "fileUri": output.absoluteString]
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw error
    }
  }

  private func runAudioOnly(
    timelineJson: String,
    options: ExportOptions,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: String] {
    let built = try await buildForExport(try Timeline.decode(timelineJson))
    let output = try Self.outputURL(fileExtension: options.audioContainer == "wav" ? "wav" : "m4a")
    onProgress(0)
    do {
      try await Self.write(
        built.composition,
        videoComposition: nil,
        audioMix: built.audioMix,
        options: options,
        to: output,
        onProgress: onProgress
      )
      try Task.checkCancellation()
      onProgress(1)
      return ["uri": output.absoluteString, "fileUri": output.absoluteString]
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw error
    }
  }

  private static func write(
    _ composition: AVComposition,
    videoComposition: AVVideoComposition?,
    audioMix: AVAudioMix?,
    options: ExportOptions,
    to destination: URL,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let reader = try AVAssetReader(asset: composition)
    let wav = videoComposition == nil && options.audioContainer == "wav"
    let sampleRate = wav ? wavSampleRate : audioSampleRate
    let gain = options.gainDb == 0 ? nil : SampleGain(decibels: options.gainDb)
    let writer = try AVAssetWriter(outputURL: destination, fileType: videoComposition != nil ? .mp4 : (wav ? .wav : .m4a))
    writer.shouldOptimizeForNetworkUse = true
    var lanes: [Lane] = []

    if let videoComposition {
      let videoOutput = AVAssetReaderVideoCompositionOutput(
        videoTracks: composition.tracks(withMediaType: .video),
        videoSettings: [
          kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
        ]
      )
      videoOutput.videoComposition = videoComposition
      videoOutput.alwaysCopiesSampleData = false
      let videoInput = AVAssetWriterInput(
        mediaType: .video,
        outputSettings: videoSettings(options, renderSize: videoComposition.renderSize, writer: writer)
      )
      videoInput.expectsMediaDataInRealTime = false
      lanes.append(try Lane(
        reader: reader, writer: writer, output: videoOutput, input: videoInput,
        label: "trimo.export.video", progress: (composition.duration.seconds, onProgress)
      ))
    }

    let audioTracks = composition.tracks(withMediaType: .audio)
    if audioTracks.isEmpty, videoComposition == nil { throw TimelineExportError.noAudio }
    if !audioTracks.isEmpty {
      let audioOutput = AVAssetReaderAudioMixOutput(audioTracks: audioTracks, audioSettings: AudioLoudness.pcmSettings(rate: sampleRate))
      audioOutput.alwaysCopiesSampleData = gain != nil
      audioOutput.audioMix = audioMix
      audioOutput.audioTimePitchAlgorithm = .spectral
      let audioInput = AVAssetWriterInput(
        mediaType: .audio,
        outputSettings: wav
          ? AudioLoudness.pcmSettings(rate: sampleRate)
          : [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: sampleRate,
            AVNumberOfChannelsKey: AudioLoudness.channels,
            AVEncoderBitRateKey: options.audioBitrate,
          ]
      )
      audioInput.expectsMediaDataInRealTime = false
      lanes.append(try Lane(
        reader: reader, writer: writer, output: audioOutput, input: audioInput,
        label: "trimo.export.audio", progress: videoComposition == nil ? (composition.duration.seconds, onProgress) : nil,
        transform: gain.map { gain in { (buffer: CMSampleBuffer) -> CMSampleBuffer? in gain.apply(buffer) } }
      ))
    }

    guard reader.startReading() else { throw reader.error ?? ProxyError.cannotRead }
    guard writer.startWriting() else {
      reader.cancelReading()
      throw writer.error ?? ProxyError.cannotWrite
    }
    writer.startSession(atSourceTime: .zero)

    do {
      try await withTaskCancellationHandler {
        try await ProxyGenerator.pump(lanes, reader: reader, writer: writer)
      } onCancel: {
        reader.cancelReading()
      }
    } catch {
      if gain?.failed == true { throw ProxyError.cannotRead }
      throw error
    }
  }

  // Writers on devices without a hardware HEVC encoder reject HEVC settings, so H.264 is the fallback.
  private static func videoSettings(_ options: ExportOptions, renderSize: CGSize, writer: AVAssetWriter) -> [String: Any] {
    let fps = max(options.fps, 1)
    let base: [String: Any] = [
      AVVideoWidthKey: Int(renderSize.width),
      AVVideoHeightKey: Int(renderSize.height),
    ]
    let compression: [String: Any] = [
      AVVideoAverageBitRateKey: options.videoBitrate,
      AVVideoMaxKeyFrameIntervalKey: fps * 2,
      AVVideoExpectedSourceFrameRateKey: fps,
    ]
    let hevc = base.merging([
      AVVideoCodecKey: AVVideoCodecType.hevc,
      AVVideoCompressionPropertiesKey: compression,
    ]) { current, _ in current }
    if options.videoCodec == "hevc", writer.canApply(outputSettings: hevc, forMediaType: .video) {
      return hevc
    }
    return base.merging([
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoCompressionPropertiesKey: compression.merging([
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
      ]) { current, _ in current },
    ]) { current, _ in current }
  }

  static func saveToPhotos(_ file: URL) async throws -> String {
    let placeholder = PlaceholderIdentifier()
    try await PHPhotoLibrary.shared().performChanges {
      placeholder.value = PHAssetCreationRequest.creationRequestForAssetFromVideo(atFileURL: file)?
        .placeholderForCreatedAsset?
        .localIdentifier
    }
    guard let identifier = placeholder.value else { throw TimelineExportError.cannotSave }
    return identifier
  }

  nonisolated static func outputURL(fileExtension: String) throws -> URL {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent("exports", isDirectory: true)
    try? FileManager.default.removeItem(at: directory)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let stamp = Int(Date().timeIntervalSince1970 * 1000)
    return directory.appendingPathComponent("Trimo-\(stamp).\(fileExtension)")
  }
}

final class PlaceholderIdentifier: @unchecked Sendable {
  var value: String?
}
