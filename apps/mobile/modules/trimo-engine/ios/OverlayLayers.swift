import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins
import ImageIO

struct TimelineTransform: Decodable, Equatable {
  let x: Double
  let y: Double
  let scale: Double
  let rotation: Double
  let opacity: Double
}

struct TimelineOverlay: Decodable, Equatable {
  let id: String
  let uri: String
  let kind: TimelineSegmentKind
  let startUs: Double
  let inUs: Double
  let outUs: Double
  let transform: TimelineTransform
  let keyframes: [TimelineKeyframe]
  let volume: Double
}

enum OverlayContent {
  case video(trackID: CMPersistentTrackID, upright: CGAffineTransform)
  case still(CIImage)
}

struct OverlaySource {
  let content: OverlayContent
  let size: CGSize
  let timeRange: CMTimeRange
  let startUs: Double
  let transform: TimelineTransform
  let keyframes: Keyframes

  func layer(in canvas: CGSize) -> OverlayLayer {
    OverlayLayer(source: self, canvas: canvas)
  }
}

struct OverlayLayer {
  let source: OverlaySource
  let canvas: CGSize
  let opacity = CIFilter.colorMatrix()

  var timeRange: CMTimeRange { source.timeRange }

  var trackID: CMPersistentTrackID? {
    guard case let .video(trackID, _) = source.content else { return nil }
    return trackID
  }

  func image(at time: CMTime, source frames: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage? {
    let values = source.keyframes.isEmpty
      ? source.transform.values
      : source.keyframes.evaluate(at: time.microseconds - source.startUs)
    let placed: CIImage
    switch source.content {
    case let .video(trackID, upright):
      guard let frame = frames(trackID) else { return nil }
      placed = CIImage(cvPixelBuffer: frame).transformed(by: upright.concatenating(placement(values)))
    case let .still(image):
      placed = image.transformed(by: placement(values))
    }
    guard values[4] < 1 else { return placed }
    opacity.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(max(values[4], 0)))
    return placed.filtered(by: opacity)
  }

  // Core Image is y-up, so a clockwise rotation on screen is a negative angle here.
  private func placement(_ values: SIMD8<Double>) -> CGAffineTransform {
    let size = source.size
    let scale = size.width > 0 ? CGFloat(values[2]) * canvas.width / size.width : 0
    return CGAffineTransform(translationX: -size.width / 2, y: -size.height / 2)
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(rotationAngle: -CGFloat(values[3]) * .pi / 180))
      .concatenating(CGAffineTransform(
        translationX: CGFloat(values[0]) * canvas.width,
        y: (1 - CGFloat(values[1])) * canvas.height
      ))
  }
}

struct BuiltOverlays {
  let sources: [OverlaySource]
  let audio: [AVAudioMixInputParameters]
}

extension TimelineCompositionBuilder {
  func buildOverlays(
    _ overlays: [TimelineOverlay],
    in composition: AVMutableComposition,
    longSide: CGFloat
  ) async throws -> BuiltOverlays {
    var sources: [OverlaySource] = []
    var audio: [AVAudioMixInputParameters] = []
    for overlay in overlays {
      try Task.checkCancellation()
      let start = cmTime(us: overlay.startUs)
      let duration = cmTime(us: max(overlay.outUs - overlay.inUs, 0))
      guard duration > .zero else { continue }
      switch overlay.kind {
      case .image:
        guard let image = await still(for: overlay.uri, longSide: longSide) else { continue }
        sources.append(OverlaySource(
          content: .still(image),
          size: image.extent.size,
          timeRange: CMTimeRange(start: start, duration: duration),
          startUs: overlay.startUs,
          transform: overlay.transform,
          keyframes: overlay.animation
        ))
      case .video:
        guard let placed = try await addVideo(overlay, start: start, duration: duration, to: composition) else { continue }
        sources.append(placed.source)
        if let parameters = placed.audio {
          audio.append(parameters)
        }
      }
    }
    return BuiltOverlays(sources: sources, audio: audio)
  }

  private func addVideo(
    _ overlay: TimelineOverlay,
    start: CMTime,
    duration: CMTime,
    to composition: AVMutableComposition
  ) async throws -> (source: OverlaySource, audio: AVAudioMixInputParameters?)? {
    let asset = asset(for: overlay.uri)
    guard let sourceVideo = try await asset.loadTracks(withMediaType: .video).first else { return nil }
    let (sourceRange, preferredTransform, naturalSize) = try await sourceVideo.load(
      .timeRange, .preferredTransform, .naturalSize
    )
    let requested = CMTimeRange(start: cmTime(us: overlay.inUs), duration: duration)
    let range = requested.intersection(sourceRange)
    guard range.duration > .zero else { return nil }
    guard let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      throw TimelineCompositionError.cannotCreateTrack
    }
    let placedStart = start + (range.start - requested.start)
    Self.pad(track, to: placedStart)
    try track.insertTimeRange(range, of: sourceVideo, at: placedStart)

    let oriented = CGRect(origin: .zero, size: naturalSize).applying(preferredTransform)
    let upright = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: naturalSize.height)
      .concatenating(preferredTransform)
      .concatenating(CGAffineTransform(translationX: -oriented.minX, y: -oriented.minY))
      .concatenating(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: oriented.height))
    let source = OverlaySource(
      content: .video(trackID: track.trackID, upright: upright),
      size: oriented.size,
      timeRange: CMTimeRange(start: placedStart, duration: range.duration),
      startUs: overlay.startUs,
      transform: overlay.transform,
      keyframes: overlay.animation
    )
    let audio = try await addAudio(of: asset, range: range, at: placedStart, volume: overlay.volume, to: composition)
    return (source, audio)
  }

  private func addAudio(
    of asset: AVURLAsset,
    range: CMTimeRange,
    at start: CMTime,
    volume: Double,
    to composition: AVMutableComposition
  ) async throws -> AVAudioMixInputParameters? {
    guard volume > 0, let sourceAudio = try await asset.loadTracks(withMediaType: .audio).first else { return nil }
    let audioRange = try await range.intersection(sourceAudio.load(.timeRange))
    guard audioRange.duration > .zero else { return nil }
    guard let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      throw TimelineCompositionError.cannotCreateTrack
    }
    let audioStart = start + (audioRange.start - range.start)
    Self.pad(track, to: audioStart)
    try track.insertTimeRange(audioRange, of: sourceAudio, at: audioStart)
    let parameters = AVMutableAudioMixInputParameters(track: track)
    parameters.setVolume(Float(volume), at: .zero)
    return parameters
  }

  private func still(for uri: String, longSide: CGFloat) async -> CIImage? {
    if let cached = stills[uri] {
      return cached
    }
    guard let decoded = await Self.thumbnail(at: resolveMediaURL(uri), maxPixelSize: longSide) else { return nil }
    let image = CIImage(cgImage: decoded)
    stills[uri] = image
    return image
  }

  private nonisolated static func thumbnail(at url: URL, maxPixelSize: CGFloat) async -> CGImage? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
    ]
    return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
  }
}
