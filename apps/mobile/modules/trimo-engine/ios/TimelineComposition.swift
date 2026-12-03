import AVFoundation
import CoreGraphics
import CoreImage

struct TimelineCanvas: Decodable, Equatable {
  let width: Double
  let height: Double
  let fps: Double
}

enum TimelineSegmentKind: String, Decodable {
  case video
  case image
}

struct TimelineSegment: Decodable, Equatable {
  let clipId: String
  let uri: String
  let kind: TimelineSegmentKind
  let startUs: Double
  let inUs: Double
  let outUs: Double
  let volume: Double
  let filter: String?
  let fadeInUs: Double
  let fadeOutUs: Double
  let speed: Double
  let adjust: TimelineAdjust
  let lut: TimelineLut?
}

struct TimelineText: Decodable, Equatable {
  let id: String
  let text: String
  let startUs: Double
  let endUs: Double
  let x: Double
  let y: Double
  let size: Double
  let color: String
  let background: Bool
  let keyframes: [TimelineTextKeyframe]
  let font: String
  let align: String
  let stroke: TimelineStroke?
  let shadow: Bool
  let animIn: TimelineTextAnimation
  let animOut: TimelineTextAnimation
}

struct TimelineAudio: Decodable, Equatable {
  let id: String
  let uri: String
  let startUs: Double
  let inUs: Double
  let outUs: Double
  let volume: Double
  let fadeInUs: Double
  let fadeOutUs: Double
}

struct Timeline: Decodable, Equatable {
  let durationUs: Double
  let canvas: TimelineCanvas
  let segments: [TimelineSegment]
  let texts: [TimelineText]
  let audio: [TimelineAudio]
  let overlays: [TimelineOverlay]

  static func decode(_ json: String) throws -> Timeline {
    try JSONDecoder().decode(Timeline.self, from: Data(json.utf8))
  }
}

struct VideoPlacement {
  let time: CMTime
  let naturalSize: CGSize
  let preferredTransform: CGAffineTransform
  let filter: String?
  var still: CIImage? = nil
  let look: Look
}

struct BuiltTimeline {
  static let maxPreviewLongSide: CGFloat = 1280

  let composition: AVComposition
  let videoTrack: AVCompositionTrack?
  let placements: [VideoPlacement]
  let canvasSize: CGSize
  let frameDuration: CMTime
  let audioMix: AVAudioMix?
  let texts: [TimelineText]
  let overlays: [OverlaySource]

  func previewRenderSize(fittingPixels pixels: CGSize) -> CGSize {
    let viewScale = pixels.width > 0 && pixels.height > 0
      ? min(pixels.width / canvasSize.width, pixels.height / canvasSize.height)
      : 1
    let scale = min(1, Self.maxPreviewLongSide / max(canvasSize.width, canvasSize.height), viewScale)
    return CGSize(width: evenDimension(canvasSize.width * scale), height: evenDimension(canvasSize.height * scale))
  }

  func videoComposition(renderSize: CGSize) -> AVVideoComposition? {
    let duration = composition.duration
    guard let videoTrack, duration > .zero else { return nil }

    let textLayers = TextOverlays.render(texts, into: renderSize)
    let overlayLayers = overlays.map { $0.layer(in: renderSize) }
    let videoLayers = placements.map { placement in
      VideoLayer(
        trackID: videoTrack.trackID,
        transform: Self.coreImageTransform(
          naturalSize: placement.naturalSize,
          preferredTransform: placement.preferredTransform,
          into: renderSize
        ),
        filter: VideoFilters.make(placement.filter),
        still: placement.still,
        look: placement.look.filter(in: CGRect(origin: .zero, size: renderSize))
      )
    }
    let boundaries: [CMTime] = [.zero, duration] + placements.map(\.time)
      + overlays.flatMap { [$0.timeRange.start, $0.timeRange.end] }
    let cuts = boundaries
      .filter { $0 >= CMTime.zero && $0 <= duration }
      .sorted { $0 < $1 }
      .reduce(into: [CMTime]()) { unique, time in
        if unique.last != time {
          unique.append(time)
        }
      }
    let instructions = zip(cuts, cuts.dropFirst()).map { start, end in
      FrameInstruction(
        timeRange: CMTimeRange(start: start, end: end),
        canvas: renderSize,
        layer: placements.lastIndex { $0.time <= start }.map { videoLayers[$0] },
        overlays: overlayLayers,
        texts: textLayers
      )
    }

    let videoComposition = AVMutableVideoComposition()
    videoComposition.customVideoCompositorClass = TimelineCompositor.self
    videoComposition.renderSize = renderSize
    videoComposition.frameDuration = frameDuration
    videoComposition.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
    videoComposition.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
    videoComposition.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
    videoComposition.instructions = instructions
    return videoComposition
  }

  private static func coreImageTransform(
    naturalSize: CGSize,
    preferredTransform: CGAffineTransform,
    into canvas: CGSize
  ) -> CGAffineTransform {
    CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: naturalSize.height)
      .concatenating(aspectFitTransform(naturalSize: naturalSize, preferredTransform: preferredTransform, into: canvas))
      .concatenating(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: canvas.height))
  }

  private static func aspectFitTransform(
    naturalSize: CGSize,
    preferredTransform: CGAffineTransform,
    into canvas: CGSize
  ) -> CGAffineTransform {
    let oriented = CGRect(origin: .zero, size: naturalSize).applying(preferredTransform)
    guard oriented.width > 0, oriented.height > 0 else {
      return preferredTransform
    }
    let scale = min(canvas.width / oriented.width, canvas.height / oriented.height)
    let offsetX = (canvas.width - oriented.width * scale) / 2
    let offsetY = (canvas.height - oriented.height * scale) / 2
    return preferredTransform
      .concatenating(CGAffineTransform(translationX: -oriented.minX, y: -oriented.minY))
      .concatenating(CGAffineTransform(scaleX: scale, y: scale))
      .concatenating(CGAffineTransform(translationX: offsetX, y: offsetY))
  }
}

enum TimelineCompositionError: Error {
  case cannotCreateTrack
}

func cmTime(us: Double) -> CMTime {
  CMTime(value: CMTimeValue(us.rounded()), timescale: 1_000_000)
}

extension CMTime {
  var microseconds: Double {
    isNumeric ? seconds * 1_000_000 : 0
  }
}

func evenDimension(_ value: CGFloat) -> CGFloat {
  max(2, (value / 2).rounded() * 2)
}

func resolveMediaURL(_ uri: String) -> URL {
  if let url = URL(string: uri), url.scheme != nil {
    return url
  }
  if uri.hasPrefix("file://") {
    let path = String(uri.dropFirst("file://".count))
    return URL(fileURLWithPath: path.removingPercentEncoding ?? path)
  }
  return URL(fileURLWithPath: uri)
}

@MainActor
final class TimelineCompositionBuilder {
  private var assets: [String: AVURLAsset] = [:]
  var stills: [String: CIImage] = [:]

  func build(_ timeline: Timeline) async throws -> BuiltTimeline {
    let usedUris = Set(timeline.segments.map(\.uri) + timeline.audio.map(\.uri) + timeline.overlays.map(\.uri))
    assets = assets.filter { usedUris.contains($0.key) }
    stills = stills.filter { usedUris.contains($0.key) }

    let composition = AVMutableComposition()
    guard
      let videoTrack = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
      let audioTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    else {
      throw TimelineCompositionError.cannotCreateTrack
    }

    var placements: [VideoPlacement] = []
    let canvasSize = CGSize(width: evenDimension(timeline.canvas.width), height: evenDimension(timeline.canvas.height))

    for segment in timeline.segments.sorted(by: { $0.startUs < $1.startUs }) {
      try Task.checkCancellation()
      let start = cmTime(us: segment.startUs)
      let sourceDuration = cmTime(us: max(segment.outUs - segment.inUs, 0))
      let duration = ClipSpeed.scaled(sourceDuration, speed: segment.speed)
      guard duration > .zero else { continue }
      let end = start + duration

      switch segment.kind {
      case .image:
        Self.pad(videoTrack, to: end)
        Self.pad(audioTrack, to: end)
        if let image = await still(for: segment.uri, longSide: max(canvasSize.width, canvasSize.height)) {
          placements.append(VideoPlacement(
            time: start,
            naturalSize: image.extent.size,
            preferredTransform: .identity,
            filter: segment.filter,
            still: image,
            look: await Self.look(of: segment)
          ))
        }

      case .video:
        let asset = asset(for: segment.uri)
        guard let sourceVideo = try await asset.loadTracks(withMediaType: .video).first else {
          Self.pad(videoTrack, to: end)
          Self.pad(audioTrack, to: end)
          continue
        }
        let (sourceRange, preferredTransform, naturalSize) = try await sourceVideo.load(
          .timeRange, .preferredTransform, .naturalSize
        )
        let range = CMTimeRange(start: cmTime(us: segment.inUs), duration: sourceDuration).intersection(sourceRange)
        guard range.duration > .zero else {
          Self.pad(videoTrack, to: end)
          Self.pad(audioTrack, to: end)
          continue
        }

        Self.pad(videoTrack, to: start)
        try videoTrack.insertTimeRange(range, of: sourceVideo, at: start)
        ClipSpeed.scale(videoTrack, inserted: range.duration, at: start, speed: segment.speed)
        placements.append(VideoPlacement(
          time: start,
          naturalSize: naturalSize,
          preferredTransform: preferredTransform,
          filter: segment.filter,
          look: await Self.look(of: segment)
        ))

        if let sourceAudio = try await asset.loadTracks(withMediaType: .audio).first {
          let audioRange = try await range.intersection(sourceAudio.load(.timeRange))
          if audioRange.duration > .zero {
            let audioStart = start + ClipSpeed.scaled(audioRange.start - range.start, speed: segment.speed)
            Self.pad(audioTrack, to: audioStart)
            try audioTrack.insertTimeRange(audioRange, of: sourceAudio, at: audioStart)
            ClipSpeed.scale(audioTrack, inserted: audioRange.duration, at: audioStart, speed: segment.speed)
          }
        }
      }
    }

    let mainAudio = audioTrack.segments.allSatisfy(\.isEmpty) ? nil : audioTrack
    if mainAudio == nil {
      composition.removeTrack(audioTrack)
    }
    let builtOverlays = try await buildOverlays(
      timeline.overlays,
      in: composition,
      longSide: max(canvasSize.width, canvasSize.height)
    )
    let audioMix = try await AudioMix.build(
      main: mainAudio,
      segments: timeline.segments,
      clips: timeline.audio,
      extra: builtOverlays.audio,
      in: composition
    ) { asset(for: $0) }

    return BuiltTimeline(
      composition: composition,
      videoTrack: videoTrack.segments.isEmpty ? nil : videoTrack,
      placements: placements,
      canvasSize: canvasSize,
      frameDuration: Self.frameDuration(fps: timeline.canvas.fps),
      audioMix: audioMix,
      texts: timeline.texts,
      overlays: builtOverlays.sources
    )
  }

  func asset(for uri: String) -> AVURLAsset {
    if let cached = assets[uri] {
      return cached
    }
    let asset = AVURLAsset(
      url: resolveMediaURL(uri),
      options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]
    )
    assets[uri] = asset
    return asset
  }

  private nonisolated static func look(of segment: TimelineSegment) async -> Look {
    Look(adjust: segment.adjust, lut: segment.lut.flatMap(LookAssets.lut), chroma: nil, mask: nil)
  }

  static func pad(_ track: AVMutableCompositionTrack, to time: CMTime) {
    let end = track.segments.last?.timeMapping.target.end ?? .zero
    if time > end {
      track.insertEmptyTimeRange(CMTimeRange(start: end, end: time))
    }
  }

  private static func frameDuration(fps: Double) -> CMTime {
    guard fps.isFinite, fps > 0 else {
      return CMTime(value: 1, timescale: 30)
    }
    return CMTime(value: 1000, timescale: CMTimeScale((fps * 1000).rounded()))
  }
}
