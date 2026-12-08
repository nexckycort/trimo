import AVFoundation
import CoreGraphics

struct Stabilization: Decodable {
  let version: Int
  let zoom: Double
  let timesUs: [Double]
  let tx: [Double]
  let ty: [Double]
  let rotation: [Double]
  let scale: [Double]

  static let supportedVersion = 1

  var isValid: Bool {
    guard version == Self.supportedVersion, zoom.isFinite, zoom >= 1 else { return false }
    let count = timesUs.count
    let channels: [[Double]] = [tx, ty, rotation, scale]
    guard channels.allSatisfy({ $0.count == count && $0.allSatisfy(\.isFinite) }) else { return false }
    return scale.allSatisfy { $0 > 0 } && zip(timesUs, timesUs.dropFirst()).allSatisfy { $0 < $1 }
  }

  func correction(at timeUs: Double) -> (tx: Double, ty: Double, rotation: Double, scale: Double) {
    let last = timesUs.count - 1
    guard last >= 0 else { return (0, 0, 0, 1) }
    if timeUs <= timesUs[0] { return sample(0) }
    if timeUs >= timesUs[last] { return sample(last) }
    var low = 0
    var high = last
    while high - low > 1 {
      let middle = (low + high) / 2
      if timesUs[middle] <= timeUs {
        low = middle
      } else {
        high = middle
      }
    }
    let mix = (timeUs - timesUs[low]) / (timesUs[high] - timesUs[low])
    return (
      tx[low] + (tx[high] - tx[low]) * mix,
      ty[low] + (ty[high] - ty[low]) * mix,
      rotation[low] + (rotation[high] - rotation[low]) * mix,
      scale[low] + (scale[high] - scale[low]) * mix
    )
  }

  private func sample(_ index: Int) -> (tx: Double, ty: Double, rotation: Double, scale: Double) {
    (tx[index], ty[index], rotation[index], scale[index])
  }
}

struct ClipStabilizer {
  let stabilization: Stabilization
  let startUs: Double
  let mediaStartUs: Double
  let speed: Double

  func transform(at time: CMTime, size: CGSize) -> CGAffineTransform {
    let mediaUs = mediaStartUs + (time.microseconds - startUs) * (speed > 0 ? speed : 1)
    let correction = stabilization.correction(at: mediaUs)
    let factor = CGFloat(stabilization.zoom * correction.scale)
    return CGAffineTransform(translationX: -size.width / 2, y: -size.height / 2)
      .concatenating(CGAffineTransform(scaleX: factor, y: factor))
      .concatenating(CGAffineTransform(rotationAngle: -CGFloat(correction.rotation)))
      .concatenating(CGAffineTransform(
        translationX: size.width / 2 + CGFloat(correction.tx) * size.width,
        y: size.height / 2 - CGFloat(correction.ty) * size.height
      ))
  }
}

extension TimelineCompositionBuilder {
  func stabilizer(for segment: TimelineSegment, mediaStartUs: Double) -> ClipStabilizer? {
    guard let uri = segment.stabilize?.uri, let stabilization = stabilization(at: uri) else { return nil }
    return ClipStabilizer(stabilization: stabilization, startUs: segment.startUs, mediaStartUs: mediaStartUs, speed: segment.speed)
  }

  private func stabilization(at uri: String) -> Stabilization? {
    if let cached = stabilizations[uri] {
      return cached
    }
    guard
      let data = try? Data(contentsOf: resolveMediaURL(uri)),
      let decoded = try? JSONDecoder().decode(Stabilization.self, from: data),
      decoded.isValid
    else { return nil }
    stabilizations[uri] = decoded
    return decoded
  }
}
