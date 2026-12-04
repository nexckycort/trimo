import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins
import ImageIO

struct TimelineCutout: Decodable, Equatable {
  let uri: String
  let kind: TimelineSegmentKind
  let offsetUs: Double
  let feather: Double
}

enum MatteContent {
  case video(trackID: CMPersistentTrackID)
  case still(CIImage)
}

struct OverlayMatte {
  let content: MatteContent
  let feather: Double
  var timeRange: CMTimeRange?

  func clamping(_ range: CMTimeRange) -> CMTimeRange {
    timeRange.map { range.intersection($0) } ?? range
  }

  var trackID: CMPersistentTrackID? {
    guard case let .video(trackID) = content else { return nil }
    return trackID
  }

  // Matte values are coverage, not colour, so Core Image must not colour-manage them.
  static func still(at url: URL) -> CIImage? {
    guard
      let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { return nil }
    return CIImage(cgImage: image, options: [.colorSpace: NSNull()])
  }
}

struct CutoutFilter {
  private static let maxBlurTexels = 3.0

  let matte: OverlayMatte
  private let ramp = CIFilter.colorMatrix()
  private let clamp = CIFilter.colorClamp()
  private let blend = CIFilter.blendWithMask()
  private let featherBlur = CIFilter.gaussianBlur()

  init(matte: OverlayMatte) {
    self.matte = matte
    let width = 0.05 + matte.feather * 0.35
    let slope = CGFloat(0.5 / width)
    let bias = -CGFloat(0.5 - width) * slope
    ramp.rVector = CIVector(x: slope, y: 0, z: 0, w: 0)
    ramp.gVector = CIVector(x: 0, y: slope, z: 0, w: 0)
    ramp.bVector = CIVector(x: 0, y: 0, z: slope, w: 0)
    ramp.biasVector = CIVector(x: bias, y: bias, z: bias, w: 0)
  }

  func apply(to image: CIImage, frames: (CMPersistentTrackID) -> CVPixelBuffer?) -> CIImage {
    let mask: CIImage
    switch matte.content {
    case let .video(trackID):
      guard let buffer = frames(trackID) else { return CIImage.empty() }
      mask = CIImage(cvPixelBuffer: buffer, options: [.colorSpace: NSNull()])
    case let .still(still):
      mask = still
    }
    let extent = image.extent
    guard mask.extent.width > 0, mask.extent.height > 0 else { return image }
    let scaleX = extent.width / mask.extent.width
    let fitted = mask
      .transformed(by: CGAffineTransform(translationX: -mask.extent.minX, y: -mask.extent.minY))
      .transformed(by: CGAffineTransform(scaleX: scaleX, y: extent.height / mask.extent.height))
      .transformed(by: CGAffineTransform(translationX: extent.minX, y: extent.minY))
    let softened = matte.feather > 0
      ? blurred(fitted, radius: matte.feather * Self.maxBlurTexels * scaleX, extent: extent)
      : fitted
    ramp.inputImage = softened
    clamp.inputImage = ramp.outputImage
    blend.inputImage = image
    blend.backgroundImage = CIImage.empty()
    blend.maskImage = clamp.outputImage
    defer {
      ramp.inputImage = nil
      clamp.inputImage = nil
      blend.inputImage = nil
      blend.maskImage = nil
    }
    return blend.outputImage ?? image
  }

  private func blurred(_ image: CIImage, radius: Double, extent: CGRect) -> CIImage {
    featherBlur.inputImage = image.clampedToExtent()
    featherBlur.radius = Float(radius)
    defer { featherBlur.inputImage = nil }
    return featherBlur.outputImage?.cropped(to: extent) ?? image
  }
}

func uprightTransform(naturalSize: CGSize, preferredTransform: CGAffineTransform) -> (CGAffineTransform, CGSize) {
  let oriented = CGRect(origin: .zero, size: naturalSize).applying(preferredTransform)
  let upright = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: naturalSize.height)
    .concatenating(preferredTransform)
    .concatenating(CGAffineTransform(translationX: -oriented.minX, y: -oriented.minY))
    .concatenating(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: oriented.height))
  return (upright, oriented.size)
}

extension TimelineCompositionBuilder {
  func addMatte(
    _ cutout: TimelineCutout,
    overlayRange range: CMTimeRange,
    requestedStart: CMTime,
    at start: CMTime,
    to composition: AVMutableComposition
  ) async throws -> OverlayMatte? {
    switch cutout.kind {
    case .image:
      return OverlayMatte.still(at: resolveMediaURL(cutout.uri)).map { OverlayMatte(content: .still($0), feather: cutout.feather) }
    case .video:
      guard let matteVideo = try await asset(for: cutout.uri).loadTracks(withMediaType: .video).first else { return nil }
      let matteStart = cmTime(us: cutout.offsetUs) + (range.start - requestedStart)
      let matteRange = try await CMTimeRange(start: matteStart, duration: range.duration)
        .intersection(matteVideo.load(.timeRange))
      guard matteRange.duration > .zero else { return nil }
      guard let track = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else {
        throw TimelineCompositionError.cannotCreateTrack
      }
      let placedStart = start + (matteRange.start - matteStart)
      Self.pad(track, to: placedStart)
      try track.insertTimeRange(matteRange, of: matteVideo, at: placedStart)
      return OverlayMatte(
        content: .video(trackID: track.trackID),
        feather: cutout.feather,
        timeRange: CMTimeRange(start: placedStart, duration: matteRange.duration)
      )
    }
  }
}
