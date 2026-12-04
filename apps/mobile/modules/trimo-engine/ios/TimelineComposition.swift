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
  let filter: TimelineFilter?
  let fadeInUs: Double
  let fadeOutUs: Double
  let speed: Double
  let adjust: TimelineAdjust
  let lut: TimelineLut?
  let transform: TimelineTransform
  let keyframes: [TimelineKeyframe]
  let crop: TimelineCrop
  let flipX: Bool
  let flipY: Bool
  let transition: TimelineTransition?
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
  let rotation: Double?
  let spans: [TimelineTextSpan]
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
  let background: TimelineBackground
  let segments: [TimelineSegment]
  let texts: [TimelineText]
  let audio: [TimelineAudio]
  let overlays: [TimelineOverlay]
  let filters: [TimelineFilterSegment]

  static let schemaVersion = 4

  static func decode(_ json: String) throws -> Timeline {
    let data = Data(json.utf8)
    let version = try JSONDecoder().decode(TimelineSchema.self, from: data).schemaVersion
    guard version == schemaVersion else { throw TimelineSchemaError.unsupported(version: version) }
    return try JSONDecoder().decode(Timeline.self, from: data)
  }
}

private struct TimelineSchema: Decodable {
  let schemaVersion: Int?
}

enum TimelineSchemaError: LocalizedError {
  case unsupported(version: Int?)

  var errorDescription: String? {
    guard case let .unsupported(version) = self else { return nil }
    return "Timeline schema \(version.map(String.init) ?? "none") is not supported by this app (expected \(Timeline.schemaVersion))"
  }
}

struct VideoPlacement {
  let trackID: CMPersistentTrackID
  let time: CMTime
  let end: CMTime
  let transition: TimelineTransition?
  let naturalSize: CGSize
  let preferredTransform: CGAffineTransform
  let filter: TimelineFilter?
  let framing: ClipFraming
  var still: CIImage? = nil
  let look: Look
}

struct BuiltTimeline {
  static let maxPreviewLongSide: CGFloat = 1280

  let composition: AVComposition
  let hasVideo: Bool
  let placements: [VideoPlacement]
  let canvasSize: CGSize
  let frameDuration: CMTime
  let audioMix: AVAudioMix?
  let texts: [TimelineText]
  let overlays: [OverlaySource]
  let filters: [TimelineFilterSegment]
  let background: TimelineBackground
  let unreadable: [String]

  func previewRenderSize(fittingPixels pixels: CGSize) -> CGSize {
    let viewScale = pixels.width > 0 && pixels.height > 0
      ? min(pixels.width / canvasSize.width, pixels.height / canvasSize.height)
      : 1
    let scale = min(1, Self.maxPreviewLongSide / max(canvasSize.width, canvasSize.height), viewScale)
    return CGSize(width: evenDimension(canvasSize.width * scale), height: evenDimension(canvasSize.height * scale))
  }

  func videoComposition(renderSize: CGSize) -> AVVideoComposition? {
    let duration = composition.duration
    guard hasVideo, duration > .zero else { return nil }

    let textLayers = TextOverlays.render(texts, into: renderSize)
    let overlayLayers = overlays.map { $0.layer(in: renderSize) }
    let filterLayers = filters.compactMap(FilterLayer.init)
    let videoLayers = placements.map { placement in
      VideoLayer(
        trackID: placement.trackID,
        upright: Self.uprightTransform(naturalSize: placement.naturalSize, preferredTransform: placement.preferredTransform),
        size: CGRect(origin: .zero, size: placement.naturalSize).applying(placement.preferredTransform).size,
        filter: ClipFilter(placement.filter),
        framing: placement.framing,
        still: placement.still,
        look: placement.look.filter(in: CGRect(origin: .zero, size: renderSize))
      )
    }
    let backdrop = Backdrop(background, canvas: renderSize)
    let boundaries: [CMTime] = [.zero, duration] + placements.flatMap { [$0.time, $0.end] }
      + overlays.flatMap { [$0.timeRange.start, $0.timeRange.end] }
      + filterLayers.flatMap { [$0.timeRange.start, $0.timeRange.end] }
    let cuts = boundaries
      .filter { $0 >= CMTime.zero && $0 <= duration }
      .sorted { $0 < $1 }
      .reduce(into: [CMTime]()) { unique, time in
        if unique.last != time {
          unique.append(time)
        }
      }
    let instructions = zip(cuts, cuts.dropFirst()).map { start, end in
      let active = placements.indices.filter { placements[$0].time <= start && start < placements[$0].end }
      let transition = active.count == 2
        ? placements[active[0]].transition.map { leading in
          TransitionLayer(
            outgoing: videoLayers[active[0]],
            incoming: videoLayers[active[1]],
            kind: leading.kind,
            window: CMTimeRange(start: placements[active[1]].time, end: placements[active[0]].end)
          )
        }
        : nil
      return FrameInstruction(
        timeRange: CMTimeRange(start: start, end: end),
        canvas: renderSize,
        backdrop: backdrop,
        layer: (active.last ?? placements.lastIndex { $0.time <= start }).map { videoLayers[$0] },
        transition: transition,
        overlays: overlayLayers,
        texts: textLayers,
        filters: filterLayers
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

  private static func uprightTransform(naturalSize: CGSize, preferredTransform: CGAffineTransform) -> CGAffineTransform {
    let oriented = CGRect(origin: .zero, size: naturalSize).applying(preferredTransform)
    return CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: naturalSize.height)
      .concatenating(preferredTransform)
      .concatenating(CGAffineTransform(translationX: -oriented.minX, y: -oriented.minY))
      .concatenating(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: oriented.height))
  }
}

private struct LoadedVideo {
  let track: AVAssetTrack
  let range: CMTimeRange
  let transform: CGAffineTransform
  let size: CGSize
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

actor TimelineCompositionBuilder {
  private var assets: [String: AVURLAsset] = [:]
  var stills: [String: CIImage] = [:]
  var unreadable: Set<String> = []

  func build(_ timeline: Timeline) async throws -> BuiltTimeline {
    let usedUris = Set(timeline.segments.map(\.uri) + timeline.audio.map(\.uri) + timeline.overlays.map(\.uri))
    assets = assets.filter { usedUris.contains($0.key) }
    stills = stills.filter { usedUris.contains($0.key) }
    unreadable = []

    let composition = AVMutableComposition()
    let segments = timeline.segments.sorted { $0.startUs < $1.startUs }
    let laneCount = segments.hasTransitions ? 2 : 1
    let lanes = try (0..<laneCount).map { _ in
      guard
        let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
        let audio = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
      else {
        throw TimelineCompositionError.cannotCreateTrack
      }
      return (video: video, audio: audio)
    }

    var placements: [VideoPlacement] = []
    let canvasSize = CGSize(width: evenDimension(timeline.canvas.width), height: evenDimension(timeline.canvas.height))

    for (index, segment) in segments.enumerated() {
      try Task.checkCancellation()
      let videoTrack = lanes[index % laneCount].video
      let audioTrack = lanes[index % laneCount].audio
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
            trackID: videoTrack.trackID,
            time: start,
            end: end,
            transition: segment.transition,
            naturalSize: image.extent.size,
            preferredTransform: .identity,
            filter: segment.filter,
            framing: ClipFraming(segment),
            still: image,
            look: await Self.look(of: segment)
          ))
        } else {
          unreadable.insert(segment.uri)
        }

      case .video:
        let asset = asset(for: segment.uri)
        guard let loaded = try await readable(segment.uri, { () async throws -> LoadedVideo? in
          guard let track = try await asset.loadTracks(withMediaType: .video).first else { return nil }
          let (range, transform, size) = try await track.load(.timeRange, .preferredTransform, .naturalSize)
          return LoadedVideo(track: track, range: range, transform: transform, size: size)
        }) else {
          Self.pad(videoTrack, to: end)
          Self.pad(audioTrack, to: end)
          continue
        }
        let sourceVideo = loaded.track
        let sourceRange = loaded.range
        let preferredTransform = loaded.transform
        let naturalSize = loaded.size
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
          trackID: videoTrack.trackID,
          time: start,
          end: end,
          transition: segment.transition,
          naturalSize: naturalSize,
          preferredTransform: preferredTransform,
          filter: segment.filter,
          framing: ClipFraming(segment),
          look: await Self.look(of: segment)
        ))

        if let sourceAudio = try await readable(segment.uri, { try await asset.loadTracks(withMediaType: .audio).first }) {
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

    let mainAudio = lanes.indices.compactMap { lane -> (AVCompositionTrack, [Int])? in
      let track = lanes[lane].audio
      if track.segments.allSatisfy(\.isEmpty) {
        composition.removeTrack(track)
        return nil
      }
      return (track as AVCompositionTrack, segments.indices.filter { $0 % laneCount == lane })
    }
    let videoTracks = lanes.map(\.video).filter { !$0.segments.isEmpty }
    let builtOverlays = try await buildOverlays(
      timeline.overlays,
      in: composition,
      longSide: max(canvasSize.width, canvasSize.height)
    )
    let audioAssets = Dictionary(timeline.audio.map { ($0.uri, asset(for: $0.uri)) }) { first, _ in first }
    var audioClips: [TimelineAudio] = []
    for clip in timeline.audio {
      let asset = audioAssets[clip.uri]
      if try await readable(clip.uri, { try await asset?.loadTracks(withMediaType: .audio).first }) != nil {
        audioClips.append(clip)
      }
    }
    let audioMix = try await AudioMix.build(
      main: mainAudio,
      segments: segments,
      clips: audioClips,
      extra: builtOverlays.audio,
      in: composition
    ) { audioAssets[$0] ?? AVURLAsset(url: resolveMediaURL($0)) }

    return BuiltTimeline(
      composition: composition,
      hasVideo: !videoTracks.isEmpty,
      placements: placements,
      canvasSize: canvasSize,
      frameDuration: Self.frameDuration(fps: timeline.canvas.fps),
      audioMix: audioMix,
      texts: timeline.texts,
      overlays: builtOverlays.sources,
      filters: timeline.filters,
      background: timeline.background,
      unreadable: unreadable.sorted()
    )
  }

  func readable<T>(_ uri: String, _ load: () async throws -> T?) async throws -> T? {
    do {
      return try await load()
    } catch is CancellationError {
      throw CancellationError()
    } catch {
      unreadable.insert(uri)
      return nil
    }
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

  private static func look(of segment: TimelineSegment) async -> Look {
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
