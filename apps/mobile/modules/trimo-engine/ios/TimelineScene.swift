import AVFoundation
import CoreImage

struct FramePlan: Equatable {
  let timeRange: CMTimeRange
  let layer: Int?
  let transition: TransitionSlots?
  let overlays: [Int]
  let trackIDs: [CMPersistentTrackID]
}

struct TransitionSlots: Equatable {
  let outgoing: Int
  let incoming: Int
  let window: CMTimeRange
}

final class TimelineScene {
  private var videoLayers: [VideoLayer]
  private let transitions: [Int: TransitionLayer]
  private let overlays: [OverlayLayer]
  private static let textLead = CMTime(value: 1, timescale: 1)
  private let texts: [TextLayer]
  private let filters: [FilterLayer]
  private let backdrop: Backdrop
  private let background: CIImage
  private let black: CIImage

  init(_ built: BuiltTimeline, canvas: CGSize) {
    let extent = CGRect(origin: .zero, size: canvas)
    videoLayers = built.placements.map { placement in
      let (upright, size) = uprightTransform(naturalSize: placement.naturalSize, preferredTransform: placement.preferredTransform)
      return VideoLayer(
        trackID: placement.trackID,
        upright: upright,
        size: size,
        filter: ClipFilter(placement.filter),
        effect: ClipEffect(placement.effect, startUs: placement.framing.startUs),
        framing: placement.framing,
        still: placement.still,
        look: placement.look.filter(in: extent),
        stabilizer: placement.stabilizer,
        mask: placement.framing.mask.flatMap { MaskFilter($0, size: size) }
      )
    }
    transitions = built.plan.compactMap(\.transition).reduce(into: [Int: TransitionLayer]()) { layers, slots in
      guard layers[slots.outgoing] == nil, let leading = built.placements[slots.outgoing].transition else { return }
      layers[slots.outgoing] = TransitionLayer(
        kind: leading.kind,
        window: slots.window
      )
    }
    overlays = built.overlays.map { OverlayLayer(source: $0, canvas: canvas) }
    texts = built.texts.map { TextLayer($0, canvas: canvas) }
    filters = built.filters.compactMap(FilterLayer.init)
    let backdrop = Backdrop(built.background, canvas: canvas)
    self.backdrop = backdrop
    black = CIImage.black.cropped(to: extent)
    if case let .color(image) = backdrop {
      background = image
    } else {
      background = black
    }
  }

  func frame(_ plan: FramePlan, at time: CMTime, source: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
    let video = plan.transition.flatMap { slots in
      transitions[slots.outgoing].map { transition in
        transition.blend(
          from: clip(videoLayers[slots.outgoing], at: time, source: source),
          to: clip(videoLayers[slots.incoming], at: time, source: source),
          at: time,
          canvas: background.extent,
          black: black
        )
      }
    } ?? plan.layer.flatMap {
      videoLayers[$0].image(at: time, canvas: background.extent, backdrop: backdrop, fallback: background, source: source)
    }
    let layered = plan.overlays.reduce(video ?? background) { image, index in
      let overlay = overlays[index]
      guard overlay.timeRange.containsTime(time), let top = overlay.image(at: time, source: source) else { return image }
      return overlay.composite(top, over: image)
    }
    let graded = filters.reduce(layered) { image, layer in
      layer.timeRange.containsTime(time) ? layer.filter.apply(to: image) : image
    }
    let frame = texts.reduce(graded) { image, text in
      guard text.timeRange.containsTime(time) else {
        text.timeRange.containsTime(time + Self.textLead) ? text.prepare() : text.hide()
        return image
      }
      return text.image(at: time).composited(over: image)
    }
    return frame.cropped(to: background.extent)
  }

  func crop(_ crop: TimelineCrop, atUs: Double) {
    guard let shown = videoLayers.lastIndex(where: { $0.framing.startUs <= atUs }) else { return }
    videoLayers[shown].framing.crop = crop
  }

  private func clip(_ layer: VideoLayer, at time: CMTime, source: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
    let image = layer.image(at: time, canvas: background.extent, backdrop: backdrop, fallback: background, source: source)
    return (image ?? background).cropped(to: background.extent)
  }
}

// The lock also serialises the scene's reused CIFilters when an old and a new compositor overlap.
final class SceneStore: @unchecked Sendable {
  let canvas: CGSize
  private let lock = NSLock()
  private var scene: TimelineScene

  init(canvas: CGSize, scene: TimelineScene) {
    self.canvas = canvas
    self.scene = scene
  }

  func replace(with next: TimelineScene) {
    lock.withLock { scene = next }
  }

  func crop(_ crop: TimelineCrop, atUs: Double) {
    lock.withLock { scene.crop(crop, atUs: atUs) }
  }

  func render(_ plan: FramePlan, at time: CMTime, source: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
    lock.withLock { scene.frame(plan, at: time, source: source) }
  }
}

extension AVVideoComposition {
  var sceneStore: SceneStore? { (instructions.first as? FrameInstruction)?.store }
}

extension BuiltTimeline {
  func videoComposition(renderSize: CGSize) -> AVMutableVideoComposition? {
    guard !plan.isEmpty else { return nil }
    let store = SceneStore(canvas: renderSize, scene: TimelineScene(self, canvas: renderSize))
    let videoComposition = AVMutableVideoComposition()
    videoComposition.customVideoCompositorClass = TimelineCompositor.self
    videoComposition.renderSize = renderSize
    videoComposition.frameDuration = frameDuration
    videoComposition.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
    videoComposition.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
    videoComposition.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
    videoComposition.instructions = plan.map { FrameInstruction(plan: $0, store: store) }
    return videoComposition
  }

  func hasSameStructure(as other: BuiltTimeline) -> Bool {
    layout == other.layout && plan == other.plan && canvasSize == other.canvasSize
      && frameDuration == other.frameDuration && hasVideo == other.hasVideo
  }

  static func framePlan(
    placements: [VideoPlacement],
    overlays: [OverlaySource],
    duration: CMTime,
    hasVideo: Bool
  ) -> [FramePlan] {
    guard hasVideo, duration > .zero else { return [] }
    let videoEnd = placements.reduce(CMTime.zero) { CMTimeMaximum($0, $1.end) }
    let boundaries: [CMTime] = [.zero, duration] + placements.flatMap { [$0.time, $0.end] }
      + overlays.flatMap { [$0.timeRange.start, $0.timeRange.end] }
    let cuts = boundaries
      .filter { $0 >= CMTime.zero && $0 <= duration }
      .sorted { $0 < $1 }
      .reduce(into: [CMTime]()) { unique, time in
        if unique.last != time {
          unique.append(time)
        }
      }
    return zip(cuts, cuts.dropFirst()).map { start, end in
      let timeRange = CMTimeRange(start: start, end: end)
      let active = placements.indices.filter { placements[$0].time <= start && start < placements[$0].end }
      let transition = active.count == 2 && placements[active[0]].transition != nil
        ? TransitionSlots(
          outgoing: active[0],
          incoming: active[1],
          window: CMTimeRange(start: placements[active[1]].time, end: placements[active[0]].end)
        )
        : nil
      let layer = active.last ?? (start < videoEnd ? placements.lastIndex { $0.time <= start } : nil)
      let shown = transition.map { [$0.outgoing, $0.incoming] } ?? [layer].compactMap { $0 }
      let overlayIndices = overlays.indices.filter { overlays[$0].timeRange.intersection(timeRange).duration > .zero }
      return FramePlan(
        timeRange: timeRange,
        layer: layer,
        transition: transition,
        overlays: overlayIndices,
        trackIDs: shown.filter { placements[$0].still == nil }.map { placements[$0].trackID }
          + overlayIndices.flatMap { overlays[$0].trackIDs }
      )
    }
  }
}

struct TrackLayout: Equatable {
  let trackID: CMPersistentTrackID
  let mediaType: AVMediaType
  let segments: [SegmentLayout]
}

struct SegmentLayout: Equatable {
  let sourceURL: URL?
  let sourceTrackID: CMPersistentTrackID
  let source: CMTimeRange
  let target: CMTimeRange
}

extension AVComposition {
  var trackLayout: [TrackLayout] {
    tracks.map { track in
      TrackLayout(
        trackID: track.trackID,
        mediaType: track.mediaType,
        segments: track.segments.map { segment in
          SegmentLayout(
            sourceURL: segment.isEmpty ? nil : segment.sourceURL,
            sourceTrackID: segment.isEmpty ? kCMPersistentTrackID_Invalid : segment.sourceTrackID,
            source: segment.timeMapping.source,
            target: segment.timeMapping.target
          )
        }
      )
    }
  }
}
