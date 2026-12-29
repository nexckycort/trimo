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

func extendVisualComposition(_ composition: AVMutableComposition, to requested: CMTime) {
  let end = composition.duration
  if end < requested {
    composition.insertEmptyTimeRange(CMTimeRange(start: end, end: requested))
  }
}
