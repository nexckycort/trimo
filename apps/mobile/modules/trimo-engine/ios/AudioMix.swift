import AVFoundation

enum AudioMix {
  static func build(
    main: [(AVCompositionTrack, [Int])],
    segments: [TimelineSegment],
    clips: [TimelineAudio],
    extra: [AVAudioMixInputParameters],
    in composition: AVMutableComposition,
    asset: (String) -> AVURLAsset
  ) async throws -> AVAudioMix? {
    var parameters = try main.map { try mainParameters($0.0, indices: $0.1, of: segments) }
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

  static func levels(segments: [TimelineSegment], clips: [TimelineAudio], overlays: [TimelineOverlay]) -> [[Double]] {
    segments.map {
      [$0.startUs, $0.inUs, $0.outUs, $0.speed, $0.volume, $0.fadeInUs, $0.fadeOutUs, $0.transition?.durationUs ?? 0]
        + cleanupLevels($0.noiseReduction, $0.enhanceVoice, $0.voiceProfile, nil)
    }
      + clips.map {
        [$0.startUs, $0.inUs, $0.outUs, $0.speed, $0.volume, $0.fadeInUs, $0.fadeOutUs]
          + cleanupLevels($0.noiseReduction, $0.enhanceVoice, $0.voiceProfile, $0.duck)
      }
      + overlays.map { [$0.startUs, $0.inUs, $0.outUs, $0.volume] }
  }

  private static func cleanupLevels(_ noiseReduction: Double?, _ enhanceVoice: Bool?, _ profile: VoiceProfile?, _ duck: TimelineDuck?) -> [Double] {
    [noiseReduction ?? 0, enhanceVoice == true ? 1 : 0]
      + (profile.map { [$0.highpass, $0.lowpass, $0.peak, $0.gainDb, $0.drive] } ?? [])
      + (duck.map { [$0.amountDb, $0.attackUs, $0.releaseUs] + $0.ranges.flatMap { [$0.startUs, $0.endUs] } } ?? [])
  }

  private static func mainParameters(
    _ track: AVCompositionTrack,
    indices: [Int],
    of segments: [TimelineSegment]
  ) throws -> AVAudioMixInputParameters {
    let parameters = AVMutableAudioMixInputParameters(track: track)
    for index in indices {
      let segment = segments[index]
      let crossfade = segments.crossfadeUs(at: index)
      applyVolume(
        Float(segment.volume),
        fadeInUs: max(segment.fadeInUs, crossfade.fadeIn),
        fadeOutUs: max(segment.fadeOutUs, crossfade.fadeOut),
        startUs: segment.startUs,
        durationUs: (segment.outUs - segment.inUs) / segment.speed,
        to: parameters
      )
    }
    try CleanupTap.attach(
      indices.map { index in
        let segment = segments[index]
        let startUs = segment.startUs
        return CleanupEntry(
          startUs: startUs,
          endUs: startUs + (segment.outUs - segment.inUs) / segment.speed,
          noiseReduction: segment.noiseReduction ?? 0,
          enhance: segment.enhanceVoice ?? false,
          profile: segment.voiceProfile,
          duck: nil
        )
      },
      to: parameters
    )
    return parameters
  }

  private static func applyVolume(
    _ volume: Float,
    fadeInUs: Double,
    fadeOutUs: Double,
    startUs: Double,
    durationUs: Double,
    to parameters: AVMutableAudioMixInputParameters
  ) {
    if fadeInUs > 0 {
      parameters.setVolumeRamp(
        fromStartVolume: 0,
        toEndVolume: volume,
        timeRange: CMTimeRange(start: cmTime(us: startUs), duration: cmTime(us: fadeInUs))
      )
    } else {
      parameters.setVolume(volume, at: cmTime(us: startUs))
    }
    guard fadeOutUs > 0 else { return }
    parameters.setVolumeRamp(
      fromStartVolume: volume,
      toEndVolume: 0,
      timeRange: CMTimeRange(start: cmTime(us: startUs + durationUs - fadeOutUs), duration: cmTime(us: fadeOutUs))
    )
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
    var entries: [CleanupEntry] = []
    for clip in lane {
      try Task.checkCancellation()
      guard let source = try await asset(clip.uri).loadTracks(withMediaType: .audio).first else { continue }
      let requested = CMTimeRange(start: cmTime(us: clip.inUs), duration: cmTime(us: max(clip.outUs - clip.inUs, 0)))
      let range = try await requested.intersection(source.load(.timeRange))
      guard range.duration > .zero else { continue }
      let start = cmTime(us: clip.startUs + clip.timelineUs((range.start - requested.start).microseconds))
      TimelineCompositionBuilder.pad(track, to: start)
      try track.insertTimeRange(range, of: source, at: start)
      if clip.speed != 1 {
        track.scaleTimeRange(
          CMTimeRange(start: start, duration: range.duration),
          toDuration: cmTime(us: clip.timelineUs(range.duration.microseconds))
        )
      }
      applyVolume(
        Float(clip.volume),
        fadeInUs: clip.fadeInUs,
        fadeOutUs: clip.fadeOutUs,
        startUs: clip.startUs,
        durationUs: clip.durationUs,
        to: parameters
      )
      entries.append(
        CleanupEntry(
          startUs: clip.startUs,
          endUs: clip.startUs + clip.durationUs,
          noiseReduction: clip.noiseReduction ?? 0,
          enhance: clip.enhanceVoice ?? false,
          profile: clip.voiceProfile,
          duck: clip.duck
        )
      )
    }
    try CleanupTap.attach(entries, to: parameters)
    if track.segments.allSatisfy(\.isEmpty) {
      composition.removeTrack(track)
      return nil
    }
    return parameters
  }

  private static func lanes(_ clips: [TimelineAudio]) -> [[TimelineAudio]] {
    clips.sorted { $0.startUs < $1.startUs }.reduce(into: [[TimelineAudio]]()) { lanes, clip in
      let free = lanes.firstIndex { lane in
        lane.last.map { $0.startUs + $0.durationUs <= clip.startUs } ?? true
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
    let asset = await AVURLAsset(url: openMediaURL(uri), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    return try await asset.load(.duration).microseconds
  }
}
