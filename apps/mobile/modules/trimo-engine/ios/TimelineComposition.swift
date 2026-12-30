import AVFoundation
import CoreGraphics
import CoreImage

struct VoiceProfile: Decodable, Equatable {
  let highpass: Double
  let lowpass: Double
  let peak: Double
  let gainDb: Double
  let drive: Double
}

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
  let mask: TimelineMask?
  let transition: TimelineTransition?
  let effect: TimelineEffect?
  let stabilize: TimelineStabilize?
  let noiseReduction: Double?
  let enhanceVoice: Bool?
  let voiceProfile: VoiceProfile?
}

struct TimelineStabilize: Decodable, Equatable {
  let uri: String
}

struct TimelineTextBox: Decodable, Hashable {
  let color: String
  let radius: Double
  let lines: Bool
  let tail: Bool?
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
  let box: TimelineTextBox?
  let keyframes: [TimelineTextKeyframe]
  let font: String
  let align: String
  let stroke: TimelineStroke?
  let shadow: Bool
  let animIn: TimelineTextAnimation
  let animOut: TimelineTextAnimation
  let animLoop: TimelineTextLoop
  let rotation: Double?
  let spans: [TimelineTextSpan]
}

struct TimelineRange: Decodable, Equatable {
  let startUs: Double
  let endUs: Double
}

struct TimelineDuck: Decodable, Equatable {
  let amountDb: Double
  let attackUs: Double
  let releaseUs: Double
  let ranges: [TimelineRange]
}

struct TimelineAudio: Decodable, Equatable {
  let uri: String
  let startUs: Double
  let inUs: Double
  let outUs: Double
  let volume: Double
  let fadeInUs: Double
  let fadeOutUs: Double
  let speed: Double
  let noiseReduction: Double?
  let enhanceVoice: Bool?
  let voiceProfile: VoiceProfile?
  let duck: TimelineDuck?

  var durationUs: Double { timelineUs(outUs - inUs) }

  func timelineUs(_ sourceUs: Double) -> Double {
    (sourceUs * 100 / (speed * 100).rounded()).rounded(.down)
  }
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
  let fonts: [String: String]
  let hiddenTextIds: Set<String>?

  static let schemaVersion = 17

  static func decode(_ json: String) throws -> Timeline {
    let data = Data(json.utf8)
    let version = try JSONDecoder().decode(TimelineSchema.self, from: data).schemaVersion
    guard version == schemaVersion else { throw TimelineSchemaError.unsupported(version: version) }
    let timeline = try JSONDecoder().decode(Timeline.self, from: data)
    TextFonts.register(timeline.fonts)
    return timeline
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
  let effect: TimelineEffect?
  let framing: ClipFraming
  var still: CIImage? = nil
  let look: Look
  var stabilizer: ClipStabilizer? = nil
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
  let layout: [TrackLayout]
  let plan: [FramePlan]
  let audioLevels: [[Double]]

  func previewRenderSize(fittingPixels pixels: CGSize) -> CGSize {
    let viewScale = pixels.width > 0 && pixels.height > 0
      ? min(pixels.width / canvasSize.width, pixels.height / canvasSize.height)
      : 1
    let scale = min(1, Self.maxPreviewLongSide / max(canvasSize.width, canvasSize.height), viewScale)
    return CGSize(width: evenDimension(canvasSize.width * scale), height: evenDimension(canvasSize.height * scale))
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
  case overlappingSegments
  case cannotCreateAudioTap(OSStatus)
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
  if let url = GalleryMedia.url(for: uri) {
    return url
  }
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
  var stabilizations: [String: Stabilization] = [:]
  var unreadable: Set<String> = []

  func prepareVisualExport(_ timeline: Timeline) throws {
    try TextFonts.prepareExport(timeline.fonts)
    for uri in Set(timeline.segments.compactMap(\.lut?.uri)) {
      try Task.checkCancellation()
      try LookAssets.prepareExport(uri)
    }
  }

  func build(_ timeline: Timeline) async throws -> BuiltTimeline {
    let usedUris = Set(timeline.segments.map(\.uri) + timeline.audio.map(\.uri) + timeline.overlays.flatMap(\.pictures))
    assets = assets.filter { usedUris.contains($0.key) }
    stills = stills.filter { usedUris.contains($0.key) }
    let stabilizationUris = Set(timeline.segments.compactMap(\.stabilize?.uri))
    stabilizations = stabilizations.filter { stabilizationUris.contains($0.key) }
    unreadable = []
    await GalleryMedia.open(Array(usedUris))

    let composition = AVMutableComposition()
    let segments = timeline.segments.sorted { $0.startUs < $1.startUs }
    let laneCount = segments.hasTransitions ? 2 : 1
    func makeLane() throws -> (video: AVMutableCompositionTrack, audio: AVMutableCompositionTrack) {
      guard
        let video = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
        let audio = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
      else {
        throw TimelineCompositionError.cannotCreateTrack
      }
      return (video: video, audio: audio)
    }

    var lanes = try (0..<laneCount).map { _ in try makeLane() }
    var placements: [VideoPlacement] = []
    var audioIndices = Array(repeating: [Int](), count: laneCount)
    let canvasSize = CGSize(width: evenDimension(timeline.canvas.width), height: evenDimension(timeline.canvas.height))

    for (index, segment) in segments.enumerated() {
      try Task.checkCancellation()
      let start = cmTime(us: segment.startUs)
      let sourceDuration = cmTime(us: max(segment.outUs - segment.inUs, 0))
      let duration = ClipSpeed.scaled(sourceDuration, speed: segment.speed)
      guard duration > .zero else { continue }
      let end = start + duration
      let lane = compositionLane(preferred: index % laneCount, count: lanes.count) { slot in
        start >= compositionTrackEnd(lanes[slot].video) && start >= compositionTrackEnd(lanes[slot].audio)
      }
      if lane == lanes.count {
        guard lanes.count < 4 else { throw TimelineCompositionError.overlappingSegments }
        lanes.append(try makeLane())
        audioIndices.append([])
      }
      let videoTrack = lanes[lane].video
      let audioTrack = lanes[lane].audio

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
            effect: segment.effect,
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
        let requested = CMTimeRange(start: cmTime(us: segment.inUs), duration: sourceDuration)
        let range = requested.intersection(loaded.range)
        guard range.duration > .zero else {
          Self.pad(videoTrack, to: end)
          Self.pad(audioTrack, to: end)
          continue
        }

        let videoStart = start + ClipSpeed.scaled(range.start - requested.start, speed: segment.speed)
        let videoDuration = ClipSpeed.scaled(range.duration, speed: segment.speed)
        guard videoDuration > .zero else { continue }
        Self.pad(videoTrack, to: videoStart)
        try videoTrack.insertTimeRange(range, of: loaded.track, at: videoStart)
        ClipSpeed.scale(videoTrack, inserted: range.duration, at: videoStart, speed: segment.speed)
        placements.append(VideoPlacement(
          trackID: videoTrack.trackID,
          time: videoStart,
          end: videoStart + videoDuration,
          transition: segment.transition,
          naturalSize: loaded.size,
          preferredTransform: loaded.transform,
          filter: segment.filter,
          effect: segment.effect,
          framing: ClipFraming(segment),
          look: await Self.look(of: segment),
          stabilizer: stabilizer(for: segment, mediaStartUs: range.start.microseconds)
        ))

        if let sourceAudio = try await readable(segment.uri, { try await asset.loadTracks(withMediaType: .audio).first }) {
          let audioRange = try await range.intersection(sourceAudio.load(.timeRange))
          if audioRange.duration > .zero {
            let audioStart = start + ClipSpeed.scaled(audioRange.start - requested.start, speed: segment.speed)
            audioIndices[lane].append(index)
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
      return (track as AVCompositionTrack, audioIndices[lane])
    }
    let videoTracks = lanes.map(\.video).filter { !$0.segments.isEmpty }
    if let mainVideo = videoTracks.first {
      Self.pad(mainVideo, to: cmTime(us: timeline.durationUs))
    }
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

    let hasVisuals = !videoTracks.isEmpty || !placements.isEmpty || !builtOverlays.sources.isEmpty
    if hasVisuals {
      try extendVisualComposition(composition, to: cmTime(us: timeline.durationUs))
    }
    return BuiltTimeline(
      composition: composition,
      hasVideo: hasVisuals,
      placements: placements,
      canvasSize: canvasSize,
      frameDuration: Self.frameDuration(fps: timeline.canvas.fps),
      audioMix: audioMix,
      texts: timeline.texts.filter { timeline.hiddenTextIds?.contains($0.id) != true },
      overlays: builtOverlays.sources,
      filters: timeline.filters,
      background: timeline.background,
      unreadable: unreadable.sorted(),
      layout: composition.trackLayout,
      plan: BuiltTimeline.framePlan(
        placements: placements,
        overlays: builtOverlays.sources,
        duration: composition.duration,
        hasVideo: hasVisuals
      ),
      audioLevels: AudioMix.levels(segments: segments, clips: audioClips, overlays: timeline.overlays)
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
    let url = resolveMediaURL(uri)
    let asset = AVURLAsset(
      url: url,
      options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]
    )
    if url.isFileURL {
      assets[uri] = asset
    }
    return asset
  }

  private static func look(of segment: TimelineSegment) async -> Look {
    Look(adjust: segment.adjust, lut: segment.lut.flatMap(LookAssets.lut), chroma: nil, mask: nil)
  }

  static func pad(_ track: AVMutableCompositionTrack, to time: CMTime) {
    padCompositionTrack(track, to: time)
  }

  private static func frameDuration(fps: Double) -> CMTime {
    CMTime(value: 1000, timescale: CMTimeScale((fps * 1000).rounded()))
  }
}
