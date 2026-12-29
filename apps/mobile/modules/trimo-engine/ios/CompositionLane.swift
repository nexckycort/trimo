import AVFoundation

func compositionLane(preferred: Int, count: Int, available: (Int) -> Bool) -> Int {
  if available(preferred) { return preferred }
  return (0..<count).first(where: available) ?? count
}

func compositionTrackEnd(_ track: AVMutableCompositionTrack) -> CMTime {
  track.segments.last?.timeMapping.target.end ?? .zero
}

func padCompositionTrack(_ track: AVMutableCompositionTrack, to time: CMTime) {
  let end = compositionTrackEnd(track)
  if time > end {
    track.insertEmptyTimeRange(CMTimeRange(start: end, end: time))
  }
}

func extendVisualComposition(
  _ composition: AVMutableComposition,
  to requested: CMTime,
  clockURL: URL? = Bundle.main.url(forResource: "TrimoStillClock", withExtension: "mp4")
) throws {
  guard requested > .zero else { return }
  let hasFrames = composition.tracks(withMediaType: .video).contains { track in
    track.segments.contains { !$0.isEmpty }
  }
  if !hasFrames {
    guard let clockURL else { throw CocoaError(.fileNoSuchFile) }
    let asset = AVURLAsset(url: clockURL)
    guard let source = asset.tracks(withMediaType: .video).first,
      let clock = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw CocoaError(.fileReadCorruptFile) }
    try withExtendedLifetime(asset) {
      let range = source.timeRange
      guard range.isValid, range.duration > .zero else { throw CocoaError(.fileReadCorruptFile) }
      try clock.insertTimeRange(range, of: source, at: .zero)
      clock.scaleTimeRange(CMTimeRange(start: .zero, duration: range.duration), toDuration: requested)
    }
  }
  let end = composition.duration
  if end.isNumeric && end < requested {
    composition.insertEmptyTimeRange(CMTimeRange(start: end, end: requested))
  }
}
