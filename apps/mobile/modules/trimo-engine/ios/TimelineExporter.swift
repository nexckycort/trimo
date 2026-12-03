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
}

enum TimelineExportError: Error {
  case busy
  case empty
  case invalidSize
  case photosDenied
  case cannotSave
}

@MainActor
final class TimelineExporter {
  private static let audioSampleRate = 44_100
  private static let audioChannels = 2

  private let builder = TimelineCompositionBuilder()
  private var task: Task<[String: String], Error>?

  func export(
    timelineJson: String,
    options: ExportOptions,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: String] {
    guard task == nil else { throw TimelineExportError.busy }
    let task = Task { try await run(timelineJson: timelineJson, options: options, onProgress: onProgress) }
    self.task = task
    UIApplication.shared.isIdleTimerDisabled = true
    defer {
      self.task = nil
      UIApplication.shared.isIdleTimerDisabled = false
    }
    return try await task.value
  }

  func cancel() {
    task?.cancel()
  }

  private func run(
    timelineJson: String,
    options: ExportOptions,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws -> [String: String] {
    guard options.width > 0, options.height > 0 else { throw TimelineExportError.invalidSize }
    let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
    guard status == .authorized || status == .limited else { throw TimelineExportError.photosDenied }

    let timeline = try Timeline.decode(timelineJson)
    let built = try await builder.build(timeline)
    let renderSize = CGSize(width: evenDimension(CGFloat(options.width)), height: evenDimension(CGFloat(options.height)))
    guard let videoComposition = built.videoComposition(renderSize: renderSize) else {
      throw TimelineExportError.empty
    }

    let output = try Self.outputURL()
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
      let identifier = try await Self.saveToPhotos(output)
      onProgress(1)
      return ["uri": "ph://\(identifier)", "fileUri": output.absoluteString]
    } catch {
      try? FileManager.default.removeItem(at: output)
      throw error
    }
  }

  private static func write(
    _ composition: AVComposition,
    videoComposition: AVVideoComposition,
    audioMix: AVAudioMix?,
    options: ExportOptions,
    to destination: URL,
    onProgress: @escaping @Sendable (Double) -> Void
  ) async throws {
    let reader = try AVAssetReader(asset: composition)
    let writer = try AVAssetWriter(outputURL: destination, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true

    let videoOutput = AVAssetReaderVideoCompositionOutput(
      videoTracks: composition.tracks(withMediaType: .video),
      videoSettings: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
      ]
    )
    videoOutput.videoComposition = videoComposition
    videoOutput.alwaysCopiesSampleData = false
    let fps = max(options.fps, 1)
    let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: Int(videoComposition.renderSize.width),
      AVVideoHeightKey: Int(videoComposition.renderSize.height),
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: options.videoBitrate,
        AVVideoMaxKeyFrameIntervalKey: fps * 2,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoExpectedSourceFrameRateKey: fps,
      ],
    ])
    videoInput.expectsMediaDataInRealTime = false

    var lanes = try [Lane(
      reader: reader, writer: writer, output: videoOutput, input: videoInput,
      label: "trimo.export.video", progress: (composition.duration.seconds, onProgress)
    )]

    let audioTracks = composition.tracks(withMediaType: .audio)
    if !audioTracks.isEmpty {
      let audioOutput = AVAssetReaderAudioMixOutput(audioTracks: audioTracks, audioSettings: [
        AVFormatIDKey: kAudioFormatLinearPCM,
        AVSampleRateKey: audioSampleRate,
        AVNumberOfChannelsKey: audioChannels,
        AVLinearPCMBitDepthKey: 16,
        AVLinearPCMIsFloatKey: false,
        AVLinearPCMIsBigEndianKey: false,
        AVLinearPCMIsNonInterleaved: false,
      ])
      audioOutput.alwaysCopiesSampleData = false
      audioOutput.audioMix = audioMix
      audioOutput.audioTimePitchAlgorithm = .spectral
      let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
        AVFormatIDKey: kAudioFormatMPEG4AAC,
        AVSampleRateKey: audioSampleRate,
        AVNumberOfChannelsKey: audioChannels,
        AVEncoderBitRateKey: options.audioBitrate,
      ])
      audioInput.expectsMediaDataInRealTime = false
      lanes.append(try Lane(
        reader: reader, writer: writer, output: audioOutput, input: audioInput,
        label: "trimo.export.audio", progress: nil
      ))
    }

    guard reader.startReading() else { throw reader.error ?? ProxyError.cannotRead }
    guard writer.startWriting() else {
      reader.cancelReading()
      throw writer.error ?? ProxyError.cannotWrite
    }
    writer.startSession(atSourceTime: .zero)

    try await withTaskCancellationHandler {
      try await ProxyGenerator.pump(lanes, reader: reader, writer: writer)
    } onCancel: {
      reader.cancelReading()
    }
  }

  private static func saveToPhotos(_ file: URL) async throws -> String {
    let placeholder = PlaceholderIdentifier()
    try await PHPhotoLibrary.shared().performChanges {
      placeholder.value = PHAssetCreationRequest.creationRequestForAssetFromVideo(atFileURL: file)?
        .placeholderForCreatedAsset?
        .localIdentifier
    }
    guard let identifier = placeholder.value else { throw TimelineExportError.cannotSave }
    return identifier
  }

  private static func outputURL() throws -> URL {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent("exports", isDirectory: true)
    try? FileManager.default.removeItem(at: directory)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let stamp = Int(Date().timeIntervalSince1970 * 1000)
    return directory.appendingPathComponent("Trimo-\(stamp).mp4")
  }
}

private final class PlaceholderIdentifier: @unchecked Sendable {
  var value: String?
}
