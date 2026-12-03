import AVFoundation
import ExpoModulesCore
import UIKit

final class TrimoPreviewView: ExpoView {
  let onTimeUpdate = EventDispatcher()
  let onPlaybackEnded = EventDispatcher()
  let onTimelineError = EventDispatcher()

  private let player = AVPlayer()
  private let playerLayer = AVPlayerLayer()
  private let builder = TimelineCompositionBuilder()

  private static let scrubTolerance = CMTime(value: 1, timescale: 10)
  private static let scrubForwardBuffer: TimeInterval = 0.5
  private static let resizeDebounce: TimeInterval = 0.15

  private var timeline: Timeline?
  private var built: BuiltTimeline?
  private var renderSize = CGSize.zero
  private var laidOutSize = CGSize.zero
  private var pendingResize: DispatchWorkItem?
  private var timePayload: [String: Any] = ["timeUs": 0.0]
  private var buildTask: Task<Void, Never>?
  private var timeObserver: Any?
  private var endObserver: NSObjectProtocol?
  private var statusObservation: NSKeyValueObservation?
  private var itemGeneration = 0

  private var chaseTime = CMTime.zero
  private var isSeekInProgress = false
  private var hasPendingSeek = false
  private var wantsPlayback = false
  private var resumeAfterSeek = false
  private var isScrubbing = false
  private var isMuted = false
  private var needsExactSeek = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black

    player.automaticallyWaitsToMinimizeStalling = false
    player.actionAtItemEnd = .pause

    playerLayer.player = player
    playerLayer.videoGravity = .resizeAspect
    playerLayer.backgroundColor = UIColor.black.cgColor
    layer.addSublayer(playerLayer)

    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)

    timeObserver = player.addPeriodicTimeObserver(
      forInterval: CMTime(value: 1, timescale: 10),
      queue: .main
    ) { [weak self] time in
      MainActor.assumeIsolated {
        self?.handlePeriodicTime(time)
      }
    }
  }

  deinit {
    buildTask?.cancel()
    pendingResize?.cancel()
    if let timeObserver {
      player.removeTimeObserver(timeObserver)
    }
    if let endObserver {
      NotificationCenter.default.removeObserver(endObserver)
    }
    statusObservation?.invalidate()
    player.pause()
    player.replaceCurrentItem(with: nil)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    playerLayer.frame = bounds
    CATransaction.commit()

    guard bounds.size != laidOutSize else { return }
    laidOutSize = bounds.size
    scheduleRenderSizeUpdate()
  }

  // MARK: - Props

  func setTimeline(_ json: String) {
    let next: Timeline
    do {
      next = try Timeline.decode(json)
    } catch {
      log.error("TrimoEngine: invalid timeline JSON: \(error)")
      onTimelineError(["message": error.localizedDescription])
      return
    }
    guard next != timeline else { return }
    timeline = next

    buildTask?.cancel()
    buildTask = Task { @MainActor [weak self, builder] in
      do {
        let built = try await builder.build(next)
        guard !Task.isCancelled, let self, self.timeline == next else { return }
        self.install(built)
      } catch is CancellationError {
        return
      } catch {
        log.error("TrimoEngine: failed to build composition: \(error)")
      }
    }
  }

  // MARK: - Playback

  func play() {
    try? AVAudioSession.sharedInstance().setActive(true)
    wantsPlayback = true
    guard let item = player.currentItem else { return }
    if item.duration.isNumeric, currentPlayheadTime() >= item.duration {
      seek(toUs: 0)
    }
    if isSeekInProgress || hasPendingSeek {
      resumeAfterSeek = true
      return
    }
    player.play()
  }

  func pause() {
    wantsPlayback = false
    resumeAfterSeek = false
    player.pause()
  }

  func seek(toUs timeUs: Double) {
    chaseTime = cmTime(us: max(timeUs, 0))
    hasPendingSeek = true
    needsExactSeek = isScrubbing
    if !isSeekInProgress {
      trySeekToChaseTime()
    }
  }

  func setScrubbing(_ enabled: Bool) {
    guard enabled != isScrubbing else { return }
    isScrubbing = enabled
    player.isMuted = enabled || isMuted
    player.currentItem?.preferredForwardBufferDuration = enabled ? Self.scrubForwardBuffer : 0
    guard !enabled, needsExactSeek else { return }
    needsExactSeek = false
    hasPendingSeek = true
    trySeekToChaseTime()
  }

  func setMuted(_ muted: Bool) {
    isMuted = muted
    player.isMuted = muted || isScrubbing
  }

  func currentTimeUs() -> Double {
    currentPlayheadTime().microseconds
  }

  private func currentPlayheadTime() -> CMTime {
    if isSeekInProgress || hasPendingSeek {
      return chaseTime
    }
    let time = player.currentTime()
    return time.isNumeric ? time : .zero
  }

  // MARK: - Item swapping

  private func install(_ built: BuiltTimeline) {
    let resumeTime = player.currentItem == nil ? chaseTime : currentPlayheadTime()

    let item = AVPlayerItem(asset: built.composition)
    renderSize = built.previewRenderSize(fittingPixels: viewPixelSize)
    item.videoComposition = built.videoComposition(renderSize: renderSize)
    item.audioMix = built.audioMix
    item.audioTimePitchAlgorithm = .spectral
    item.seekingWaitsForVideoCompositionRendering = true
    if isScrubbing {
      item.preferredForwardBufferDuration = Self.scrubForwardBuffer
    }
    self.built = built

    itemGeneration += 1
    isSeekInProgress = false
    observe(item)
    player.replaceCurrentItem(with: item)

    let duration = built.composition.duration
    chaseTime = duration.isNumeric ? min(resumeTime, duration) : .zero
    hasPendingSeek = true
    resumeAfterSeek = wantsPlayback
    if !wantsPlayback {
      player.pause()
    }
    trySeekToChaseTime()
  }

  // MARK: - Preview render size

  private var viewPixelSize: CGSize {
    let scale = traitCollection.displayScale
    return CGSize(width: bounds.width * scale, height: bounds.height * scale)
  }

  private func scheduleRenderSizeUpdate() {
    pendingResize?.cancel()
    let work = DispatchWorkItem { [weak self] in
      MainActor.assumeIsolated {
        self?.applyRenderSize()
      }
    }
    pendingResize = work
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.resizeDebounce, execute: work)
  }

  private func applyRenderSize() {
    pendingResize = nil
    guard let built, let item = player.currentItem else { return }
    let size = built.previewRenderSize(fittingPixels: viewPixelSize)
    guard size != renderSize else { return }
    renderSize = size
    item.videoComposition = built.videoComposition(renderSize: size)
    guard player.rate == 0 else { return }
    chaseTime = currentPlayheadTime()
    hasPendingSeek = true
    trySeekToChaseTime()
  }

  private func observe(_ item: AVPlayerItem) {
    if let endObserver {
      NotificationCenter.default.removeObserver(endObserver)
    }
    endObserver = NotificationCenter.default.addObserver(
      forName: AVPlayerItem.didPlayToEndTimeNotification,
      object: item,
      queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated {
        self?.handlePlaybackEnded()
      }
    }

    statusObservation?.invalidate()
    let generation = itemGeneration
    statusObservation = item.observe(\.status, options: [.new]) { [weak self] _, _ in
      Task { @MainActor [weak self] in
        guard let self, generation == self.itemGeneration else { return }
        self.trySeekToChaseTime()
      }
    }
  }

  // MARK: - Chase-time seeking (Technical Q&A QA1820)

  private func trySeekToChaseTime() {
    guard hasPendingSeek, !isSeekInProgress, player.currentItem?.status == .readyToPlay else { return }
    actuallySeekToChaseTime()
  }

  private func actuallySeekToChaseTime() {
    isSeekInProgress = true
    hasPendingSeek = false
    let generation = itemGeneration
    let tolerance = isScrubbing ? Self.scrubTolerance : .zero
    player.seek(to: chaseTime, toleranceBefore: tolerance, toleranceAfter: tolerance) { [weak self] _ in
      Task { @MainActor [weak self] in
        self?.seekDidFinish(generation: generation)
      }
    }
  }

  private func seekDidFinish(generation: Int) {
    guard generation == itemGeneration else { return }
    isSeekInProgress = false
    if hasPendingSeek {
      trySeekToChaseTime()
      return
    }
    if resumeAfterSeek {
      resumeAfterSeek = false
      if wantsPlayback {
        player.play()
      }
    }
  }

  // MARK: - Observers

  private func handlePeriodicTime(_ time: CMTime) {
    guard player.rate != 0, !isSeekInProgress, !hasPendingSeek, time.isNumeric else { return }
    timePayload["timeUs"] = time.microseconds
    onTimeUpdate(timePayload)
  }

  private func handlePlaybackEnded() {
    wantsPlayback = false
    resumeAfterSeek = false
    if let duration = player.currentItem?.duration, duration.isNumeric {
      timePayload["timeUs"] = duration.microseconds
      onTimeUpdate(timePayload)
    }
    onPlaybackEnded()
  }
}
