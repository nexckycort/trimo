import AVFoundation

enum ClipSpeed {
  static func scaled(_ duration: CMTime, speed: Double) -> CMTime {
    guard speed > 0, speed != 1 else { return duration }
    return cmTime(us: (duration.microseconds / speed).rounded())
  }

  static func scale(_ track: AVMutableCompositionTrack, inserted duration: CMTime, at start: CMTime, speed: Double) {
    guard speed > 0, speed != 1, duration > .zero else { return }
    track.scaleTimeRange(CMTimeRange(start: start, duration: duration), toDuration: scaled(duration, speed: speed))
  }
}
