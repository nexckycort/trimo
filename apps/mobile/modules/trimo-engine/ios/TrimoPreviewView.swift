import AVFoundation
import ExpoModulesCore
import UIKit

final class TrimoPreviewView: ExpoView {
  let onTimeUpdate = EventDispatcher()
  let onPlaybackEnded = EventDispatcher()
  let onPlaybackInterrupted = EventDispatcher()
  let onTimelineError = EventDispatcher()
  let onError = EventDispatcher()
  let onTimelineApplied = EventDispatcher()

  var requestedRevision = 0

  private let player = AVPlayer()
  private let playerLayer = AVPlayerLayer()
  private let builder = TimelineCompositionBuilder()

  private static let scrubTolerance = CMTime(value: 1, timescale: 10)
  private static let scrubForwardBuffer: TimeInterval = 0.5
  private static let resizeDebounce: TimeInterval = 0.15
  // A playing item reports no frame for a restyle, so it counts as shown after about two display frames.
  private static let restyleFrameDelay: TimeInterval = 0.04

  private var timelineJson: String?
  private var drawnJson: String?
  private var appliedRevision = 0
  private var built: BuiltTimeline?
  private var renderSize = CGSize.zero
  private var pendingRenderSize: CGSize?
  private var timelineRevision = 0
  private var laidOutSize = CGSize.zero
  private var pendingResize: DispatchWorkItem?
  private var timePayload: [String: Any] = ["timeUs": 0.0]
  private var buildTask: Task<Void, Never>?
  private var timeObserver: Any?
  private var endObserver: NSObjectProtocol?
  private var backgroundObserver: NSObjectProtocol?
  private var statusObservation: NSKeyValueObservation?
  private var itemGeneration = 0
  private var seekID = 0

  private var chaseTime = CMTime.zero
  private var isSeekInProgress = false
  private var hasPendingSeek = false
  private var wantsPlayback = false
  private var resumeAfterSeek = false
  private var isScrubbing = false
  private var isMuted = false
  private var needsExactSeek = false
  private var needsCropRedraw = false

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

    backgroundObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.didEnterBackgroundNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      MainActor.assumeIsolated {
        self?.interrupt()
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
    if let backgroundObserver {
      NotificationCenter.default.removeObserver(backgroundObserver)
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
    guard json != timelineJson else { return }
    timelineJson = json
    let pixels = viewPixelSize

    buildTask?.cancel()
    buildTask = Task { @MainActor [weak self, builder] in
      let next: Timeline
      do {
        next = try await Self.decode(json)
      } catch {
        log.error("TrimoEngine: invalid timeline JSON: \(error)")
        self?.onTimelineError(["message": error.localizedDescription])
        return
      }
      do {
        let built = try await builder.build(next)
        guard !Task.isCancelled, let self, self.timelineJson == json else { return }
        let restyled = await self.restyle(with: built)
        if restyled {
          self.drawnJson = json
          return
        }
        guard !Task.isCancelled, self.timelineJson == json else { return }
        let prepared = await Self.prepare(built, fittingPixels: pixels)
        guard !Task.isCancelled, self.timelineJson == json else { return }
        self.drawnJson = json
        self.install(built, prepared)
      } catch is CancellationError {
        return
      } catch {
        log.error("TrimoEngine: failed to build composition: \(error)")
        self?.onError(["message": "\(error)", "uris": [String]()])
      }
    }
  }

  private nonisolated static func decode(_ json: String) async throws -> Timeline {
    try Timeline.decode(json)
  }

  private nonisolated static func prepare(_ built: BuiltTimeline, fittingPixels pixels: CGSize) async -> PreparedItem {
    let renderSize = built.previewRenderSize(fittingPixels: pixels)
    let item = AVPlayerItem(asset: built.composition)
    item.videoComposition = built.videoComposition(renderSize: renderSize)
    item.audioMix = built.audioMix
    item.audioTimePitchAlgorithm = .spectral
    item.seekingWaitsForVideoCompositionRendering = true
    return PreparedItem(item: item, renderSize: renderSize)
  }

  private nonisolated static func videoComposition(of built: BuiltTimeline, renderSize: CGSize) async -> AVVideoComposition? {
    built.videoComposition(renderSize: renderSize)
  }

  private nonisolated static func scene(of built: BuiltTimeline, canvas: CGSize?) async -> TimelineScene? {
    canvas.map { TimelineScene(built, canvas: $0) }
  }

  // MARK: - Playback

  func play() {
    guard UIApplication.shared.applicationState != .background else { return interrupt() }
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

  private func interrupt() {
    pause()
    onPlaybackInterrupted()
  }

  func seek(toUs timeUs: Double) {
    chaseTime = cmTime(us: max(timeUs, 0))
    hasPendingSeek = true
    needsExactSeek = isScrubbing
    trySeekToChaseTime()
  }

  func setScrubbing(_ enabled: Bool) {
    guard enabled != isScrubbing else { return }
    isScrubbing = enabled
    player.isMuted = enabled || isMuted
    player.currentItem?.preferredForwardBufferDuration = enabled ? Self.scrubForwardBuffer : 0
    guard !enabled, needsExactSeek else { return }
    needsExactSeek = false
    hasPendingSeek = true
    if isSeekInProgress, player.currentItem?.status == .readyToPlay {
      actuallySeekToChaseTime()
      return
    }
    trySeekToChaseTime()
  }

  func setMuted(_ muted: Bool) {
    isMuted = muted
    player.isMuted = muted || isScrubbing
  }

  func setCrop(_ crop: TimelineCrop, atUs: Double) {
    guard let store = player.currentItem?.videoComposition?.sceneStore else { return }
    store.crop(crop, atUs: atUs)
    needsCropRedraw = player.rate == 0
    redrawCrop()
  }

  private func redrawCrop() {
    guard needsCropRedraw, !isSeekInProgress, let item = player.currentItem, let composition = item.videoComposition else { return }
    needsCropRedraw = false
    item.videoComposition = composition.mutableCopy() as? AVVideoComposition
    chaseTime = currentPlayheadTime()
    hasPendingSeek = true
    trySeekToChaseTime()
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

  private func restyle(with next: BuiltTimeline) async -> Bool {
    guard let current = built, let item = player.currentItem, next.hasSameStructure(as: current) else { return false }
    let store = item.videoComposition?.sceneStore
    let scene = await Self.scene(of: next, canvas: store?.canvas)
    guard !Task.isCancelled, item === player.currentItem, item.videoComposition?.sceneStore === store else { return false }
    built = next
    timelineRevision += 1
    if let store, let scene {
      store.replace(with: scene)
    }
    if next.audioLevels != current.audioLevels {
      item.audioMix = next.audioMix
    }
    if !next.unreadable.isEmpty {
      onError(["message": "Some media could not be read", "uris": next.unreadable])
    }
    guard player.rate == 0, let composition = item.videoComposition else {
      DispatchQueue.main.asyncAfter(deadline: .now() + Self.restyleFrameDelay) { [weak self] in
        MainActor.assumeIsolated { self?.markApplied() }
      }
      return true
    }
    item.videoComposition = composition.mutableCopy() as? AVVideoComposition
    chaseTime = currentPlayheadTime()
    hasPendingSeek = true
    trySeekToChaseTime()
    return true
  }

  private func install(_ built: BuiltTimeline, _ prepared: PreparedItem) {
    let resumeTime = player.currentItem == nil ? chaseTime : currentPlayheadTime()

    let item = prepared.item
    renderSize = prepared.renderSize
    pendingRenderSize = nil
    timelineRevision += 1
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
    if !built.unreadable.isEmpty {
      onError(["message": "Some media could not be read", "uris": built.unreadable])
    }
    if renderSize != built.previewRenderSize(fittingPixels: viewPixelSize) {
      scheduleRenderSizeUpdate()
    }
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
    guard size != (pendingRenderSize ?? renderSize) else { return }
    pendingRenderSize = size
    let revision = timelineRevision
    Task { @MainActor [weak self] in
      let composition = await Self.videoComposition(of: built, renderSize: size)
      guard let self, self.pendingRenderSize == size else { return }
      self.pendingRenderSize = nil
      guard revision == self.timelineRevision, item === self.player.currentItem else {
        self.scheduleRenderSizeUpdate()
        return
      }
      item.videoComposition = composition
      self.renderSize = size
      guard self.player.rate == 0 else { return }
      self.chaseTime = self.currentPlayheadTime()
      self.hasPendingSeek = true
      self.trySeekToChaseTime()
    }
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
    seekID += 1
    let generation = itemGeneration
    let id = seekID
    let tolerance = isScrubbing ? Self.scrubTolerance : .zero
    player.seek(to: chaseTime, toleranceBefore: tolerance, toleranceAfter: tolerance) { [weak self] _ in
      Task { @MainActor [weak self] in
        self?.seekDidFinish(generation: generation, id: id)
      }
    }
  }

  private func seekDidFinish(generation: Int, id: Int) {
    guard generation == itemGeneration, id == seekID else { return }
    isSeekInProgress = false
    if hasPendingSeek {
      trySeekToChaseTime()
      return
    }
    if needsCropRedraw {
      redrawCrop()
      return
    }
    markApplied()
    if resumeAfterSeek {
      resumeAfterSeek = false
      if wantsPlayback {
        player.play()
      }
    }
  }

  private func markApplied() {
    guard drawnJson == timelineJson, !isSeekInProgress, !hasPendingSeek, appliedRevision != requestedRevision else { return }
    appliedRevision = requestedRevision
    onTimelineApplied(["revision": requestedRevision])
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

private struct PreparedItem: @unchecked Sendable {
  let item: AVPlayerItem
  let renderSize: CGSize
}
