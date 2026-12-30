import AVFoundation
import MediaToolbox

struct CleanupEntry {
  let startUs: Double
  let endUs: Double
  let noiseReduction: Double
  let enhance: Bool
  let profile: VoiceProfile?
  let duck: TimelineDuck?

  var isActive: Bool { noiseReduction > 0 || enhance || profile != nil || duck != nil }
}

private final class VoiceChannel {
  private var high: Biquad
  private var peak: Biquad
  private var low: Biquad
  private let drive: Double

  init(_ profile: VoiceProfile, rate: Double) {
    high = .highpass(rate: rate, hz: profile.highpass, q: sqrt(0.5))
    peak = .peaking(rate: rate, hz: min(rate * 0.42, profile.peak), q: 0.85, gainDb: profile.gainDb)
    low = .lowpass(rate: rate, hz: min(rate * 0.45, profile.lowpass), q: sqrt(0.5))
    drive = profile.drive
  }

  func tick(_ sample: Double) -> Double {
    let x = peak.tick(high.tick(sample))
    return low.tick(drive == 0 ? x : x * (1 + drive * 0.35) / (1 + drive * abs(x)))
  }
}

private final class CleanupChain {
  let leftFilter: VoiceChannel?
  let rightFilter: VoiceChannel?
  let noise: NoiseReduction?
  let voice: EnhanceVoice?
  let duck: DuckGain?

  init(_ entry: CleanupEntry, rate: Double) {
    leftFilter = entry.profile.map { VoiceChannel($0, rate: rate) }
    rightFilter = entry.profile.map { VoiceChannel($0, rate: rate) }
    noise = entry.noiseReduction > 0 ? NoiseReduction(rate: rate, amount: entry.noiseReduction) : nil
    voice = entry.enhance ? EnhanceVoice(rate: rate) : nil
    duck = entry.duck.map { DuckGain($0, rate: rate) }
  }
}

final class CleanupTap {
  private let entries: [CleanupEntry]
  private var rate = 0.0
  private var channels = 0
  private var interleaved = false
  private var supported = false
  private var active = -1
  private var chain: CleanupChain?
  private var expectedFrame = Int64.min

  private init(_ entries: [CleanupEntry]) {
    self.entries = entries
  }

  static func attach(_ entries: [CleanupEntry], to parameters: AVMutableAudioMixInputParameters) throws {
    let live = entries.filter(\.isActive)
    guard !live.isEmpty else { return }
    let context = CleanupTap(live.sorted { $0.startUs < $1.startUs })
    var callbacks = MTAudioProcessingTapCallbacks(
      version: kMTAudioProcessingTapCallbacksVersion_0,
      clientInfo: Unmanaged.passRetained(context).toOpaque(),
      init: { _, clientInfo, storageOut in storageOut.pointee = clientInfo },
      finalize: { tap in Unmanaged<CleanupTap>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).release() },
      prepare: { tap, _, format in
        Unmanaged<CleanupTap>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).takeUnretainedValue().prepare(format.pointee)
      },
      unprepare: { tap in
        Unmanaged<CleanupTap>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).takeUnretainedValue().unprepare()
      },
      process: { tap, frames, _, buffers, framesOut, flagsOut in
        let context = Unmanaged<CleanupTap>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).takeUnretainedValue()
        var range = CMTimeRange()
        guard MTAudioProcessingTapGetSourceAudio(tap, frames, buffers, flagsOut, &range, framesOut) == noErr else { return }
        context.process(buffers, frames: framesOut.pointee, start: range.start)
      }
    )
    var tap: MTAudioProcessingTap?
    let status = MTAudioProcessingTapCreate(
      kCFAllocatorDefault,
      &callbacks,
      kMTAudioProcessingTapCreationFlag_PreEffects,
      &tap
    )
    guard status == noErr, let tap else {
      Unmanaged.passUnretained(context).release()
      throw TimelineCompositionError.cannotCreateAudioTap(status)
    }
    parameters.audioTapProcessor = tap
  }

  private func prepare(_ format: AudioStreamBasicDescription) {
    rate = format.mSampleRate
    channels = Int(format.mChannelsPerFrame)
    interleaved = format.mFormatFlags & kAudioFormatFlagIsNonInterleaved == 0
    supported = format.mFormatID == kAudioFormatLinearPCM
      && format.mFormatFlags & kAudioFormatFlagIsFloat != 0
      && format.mBitsPerChannel == 32
      && (1...2).contains(channels)
    if !supported {
      NSLog("Trimo audio cleanup skipped for unsupported format %@", String(describing: format))
    }
    active = -1
    chain = nil
    expectedFrame = .min
  }

  private func unprepare() {
    chain = nil
    active = -1
  }

  private func process(_ buffers: UnsafeMutablePointer<AudioBufferList>, frames: CMItemCount, start: CMTime) {
    guard supported, frames > 0, start.isNumeric else { return }
    let list = UnsafeMutableAudioBufferListPointer(buffers)
    let first = Int64((start.seconds * rate).rounded())
    if first != expectedFrame { active = -1 }
    expectedFrame = first + Int64(frames)
    var index = 0
    while index < frames {
      let us = Double(first + Int64(index)) / rate * 1_000_000
      guard let entry = entries.firstIndex(where: { us >= $0.startUs && us < $0.endUs }) else {
        index += 1
        continue
      }
      if entry != active {
        active = entry
        chain = CleanupChain(entries[entry], rate: rate)
      }
      let remaining = Int(((entries[entry].endUs - us) / 1_000_000 * rate).rounded(.up))
      let end = min(frames, index + max(1, remaining))
      run(chain, list, from: index, to: end, firstFrame: first)
      index = end
    }
  }

  private func run(
    _ chain: CleanupChain?,
    _ list: UnsafeMutableAudioBufferListPointer,
    from: Int,
    to: Int,
    firstFrame: Int64
  ) {
    guard let chain else { return }
    let stride = interleaved ? channels : 1
    guard let left = list[0].mData?.assumingMemoryBound(to: Float.self) else { return }
    let right = channels == 2
      ? (interleaved ? left + 1 : list[1].mData?.assumingMemoryBound(to: Float.self))
      : nil
    for frame in from..<to {
      let position = frame * stride
      var l = Double(left[position])
      var r = right.map { Double($0[position]) } ?? l
      if let noise = chain.noise {
        noise.tick(l, r)
        l = noise.outLeft
        r = noise.outRight
      }
      if let voice = chain.voice {
        voice.tick(l, r)
        l = voice.outLeft
        r = voice.outRight
      }
      l = chain.leftFilter?.tick(l) ?? l
      r = chain.rightFilter?.tick(r) ?? r
      if let duck = chain.duck {
        let gain = duck.gain(at: firstFrame + Int64(frame))
        l *= gain
        r *= gain
      }
      left[position] = Float(l)
      right?[position] = Float(r)
    }
  }
}
