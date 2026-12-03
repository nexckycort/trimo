import AVFoundation

@MainActor
enum AudioMix {
  static func build(
    main: AVCompositionTrack?,
    segments: [TimelineSegment],
    clips: [TimelineAudio],
    extra: [AVAudioMixInputParameters],
    in composition: AVMutableComposition,
    asset: (String) -> AVURLAsset
  ) async throws -> AVAudioMix? {
    var parameters = main.map { [mainParameters($0, segments: segments)] } ?? []
    for lane in lanes(clips) {
      if let laneParameters = try await addLane(lane, to: composition, asset: asset) {
        parameters.append(laneParameters)
      }
    }
    parameters += extra
    guard !parameters.isEmpty else { return nil }
    let mix = AVMutableAudioMix()
    mix.inputParameters = parameters
    return mix
  }

  private static func mainParameters(_ track: AVCompositionTrack, segments: [TimelineSegment]) -> AVAudioMixInputParameters {
    let parameters = AVMutableAudioMixInputParameters(track: track)
    for segment in segments.sorted(by: { $0.startUs < $1.startUs }) {
      parameters.setVolume(Float(segment.volume), at: cmTime(us: segment.startUs))
    }
    return parameters
  }

  private static func addLane(
    _ lane: [TimelineAudio],
    to composition: AVMutableComposition,
    asset: (String) -> AVURLAsset
  ) async throws -> AVAudioMixInputParameters? {
    guard let track = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else {
      throw TimelineCompositionError.cannotCreateTrack
    }
    let parameters = AVMutableAudioMixInputParameters(track: track)
    for clip in lane {
      try Task.checkCancellation()
      guard let source = try await asset(clip.uri).loadTracks(withMediaType: .audio).first else { continue }
      let requested = CMTimeRange(start: cmTime(us: clip.inUs), duration: cmTime(us: max(clip.outUs - clip.inUs, 0)))
      let range = try await requested.intersection(source.load(.timeRange))
      guard range.duration > .zero else { continue }
      let start = cmTime(us: clip.startUs) + (range.start - requested.start)
      TimelineCompositionBuilder.pad(track, to: start)
      try track.insertTimeRange(range, of: source, at: start)
      parameters.setVolume(Float(clip.volume), at: start)
    }
    if track.segments.allSatisfy(\.isEmpty) {
      composition.removeTrack(track)
      return nil
    }
    return parameters
  }

  private static func lanes(_ clips: [TimelineAudio]) -> [[TimelineAudio]] {
    clips.sorted { $0.startUs < $1.startUs }.reduce(into: [[TimelineAudio]]()) { lanes, clip in
      let free = lanes.firstIndex { lane in
        lane.last.map { $0.startUs + $0.outUs - $0.inUs <= clip.startUs } ?? true
      }
      if let free {
        lanes[free].append(clip)
      } else {
        lanes.append([clip])
      }
    }
  }
}

enum AudioProbe {
  static func durationUs(uri: String) async throws -> Double {
    let asset = AVURLAsset(url: resolveMediaURL(uri), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    return try await asset.load(.duration).microseconds
  }
}
