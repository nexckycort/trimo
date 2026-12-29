import AVFoundation

func select(_ ends: [(Int, Int)], preferred: Int = 0) -> Int {
  compositionLane(preferred: preferred, count: ends.count) { index in
    let (video, audio) = ends[index]
    return video <= 1000 && audio <= 1000
  }
}

precondition(select([(1000, 1000)]) == 0)
precondition(select([(900, 900), (900, 900)], preferred: 1) == 1)
precondition(select([(1001, 1000)]) == 1)
precondition(select([(900, 1001), (1000, 900)]) == 1)
precondition(select([(1100, 1100), (1200, 1200)]) == 2)
precondition(select([(900, 900), (1100, 1100), (1200, 1200)], preferred: 1) == 0)

func fixtureTime(_ us: Int64) -> CMTime {
  CMTime(value: us, timescale: 1_000_000)
}

func replay(_ ranges: [(Int64, Int64)], duration: Int64, alternating: Bool = false) {
  let composition = AVMutableComposition()
  var tracks: [AVMutableCompositionTrack] = []
  func addTrack() {
    guard let track = composition.addMutableTrack(
      withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid
    ) else { fatalError("Cannot allocate a visual track") }
    precondition(compositionTrackEnd(track) == .zero)
    tracks.append(track)
  }
  addTrack()
  if alternating { addTrack() }
  for (index, range) in ranges.enumerated() {
    let start = fixtureTime(range.0)
    let slot = compositionLane(preferred: alternating ? index % 2 : 0, count: tracks.count) {
      compositionTrackEnd(tracks[$0]) <= start
    }
    if slot == tracks.count { addTrack() }
    precondition(tracks.count <= 4)
    precondition(compositionTrackEnd(tracks[slot]) <= start)
    padCompositionTrack(tracks[slot], to: fixtureTime(range.1))
  }
  let requested = fixtureTime(duration)
  let url = URL(fileURLWithPath: "ios/TrimoStillClock.mp4")
  try! extendVisualComposition(composition, to: requested, clockURL: url)
  let clockTracks = composition.tracks(withMediaType: .video).filter { track in
    track.segments.contains { !$0.isEmpty }
  }
  precondition(clockTracks.count == 1)
  let end = composition.duration
  precondition(end.isNumeric && abs(end.seconds - requested.seconds) < 0.002, "Expected \(requested.seconds), got \(end.seconds)")
  try! extendVisualComposition(composition, to: fixtureTime(1), clockURL: nil)
  precondition(composition.duration == end)
}

replay([(0, 133281947)], duration: 280427392)
replay([(0, 3925000), (3925000, 64024975)], duration: 64024975)
replay([(0, 3000000), (3000000, 6000000), (6000000, 8952494), (8952494, 11952494)], duration: 11952494)
replay([(0, 3801667), (3301667, 8771667), (8771667, 19311667), (19311667, 30318334)],
       duration: 30318334, alternating: true)

var stills: [(Int64, Int64)] = [(0, 4372222)]
for index in 0..<24 {
  let start = 4372222 + Int64(index) * 3000000
  stills.append((start, start + 3000000))
}
replay(stills, duration: 76372222)
