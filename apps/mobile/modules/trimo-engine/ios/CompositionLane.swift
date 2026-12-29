import AVFoundation

func compositionLane(preferred: Int, count: Int, available: (Int) -> Bool) -> Int {
  if available(preferred) { return preferred }
  return (0..<count).first(where: available) ?? count
}

func padCompositionTrack(_ track: AVMutableCompositionTrack, to time: CMTime) {
  let end = track.segments.last?.timeMapping.target.end ?? .zero
  if time > end {
    track.insertEmptyTimeRange(CMTimeRange(start: end, end: time))
  }
}

func extendVisualComposition(_ composition: AVMutableComposition, to requested: CMTime) {
  let end = composition.duration
  if end < requested {
    composition.insertEmptyTimeRange(CMTimeRange(start: end, end: requested))
  }
}
