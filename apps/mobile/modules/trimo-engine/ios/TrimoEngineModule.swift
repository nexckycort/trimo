import ExpoModulesCore

public final class TrimoEngineModule: Module {
  @MainActor private lazy var exporter = TimelineExporter()
  @MainActor private lazy var captions = CaptionTranscriber()
  @MainActor private lazy var archive = ProjectArchive()
  @MainActor private lazy var cutouts = CutoutGenerator()
  @MainActor private lazy var motion = MotionAnalyzer()
  @MainActor private lazy var gallery = GalleryPicker()

  public func definition() -> ModuleDefinition {
    Name("TrimoEngine")

    Events("onProxyProgress", "onExportProgress", "onBeatProgress", "onReverseProgress", "onCutoutProgress", "onMotionProgress", "onCaptionProgress", "onArchiveProgress")

    Function("traceBegin") { (name: String) in
      EngineTrace.begin(name)
    }

    Function("traceEnd") { (name: String) in
      EngineTrace.end(name)
    }

    Function("reportFullyDrawn") {
      EngineTrace.mark("fully-drawn")
    }

    AsyncFunction("pickMedia") { [weak self] (options: PickMediaOptions) async throws -> [[String: Any]] in
      guard let self else { return [] }
      return try await self.gallery.pick(options, in: self.appContext)
    }

    AsyncFunction("unreadableMedia") { (uris: [String]) async -> [String] in
      await GalleryMedia.unreadable(uris)
    }

    AsyncFunction("mediaFiles") { (uris: [String]) async -> [String] in
      await GalleryMedia.open(uris)
      return uris.map { resolveMediaURL($0).absoluteString }
    }

    AsyncFunction("generateThumbnails") { (uri: String, timesUs: [Double], maxSize: Int) async throws -> [String] in
      do {
        return try await ThumbnailGenerator.generate(uri: uri, timesUs: timesUs, maxSize: maxSize)
      } catch {
        throw ThumbnailFailedException(uri).causedBy(error)
      }
    }

    AsyncFunction("detectBeats") { [weak self] (uri: String, startUs: Double, endUs: Double) async throws -> [Double] in
      do {
        return try await BeatDetector.detect(uri: uri, startUs: startUs, endUs: endUs) { progress in
          self?.sendEvent("onBeatProgress", ["progress": progress])
        }
      } catch {
        throw BeatDetectionFailedException(uri).causedBy(error)
      }
    }

    AsyncFunction("measureAudioEnergy") { (uri: String, startUs: Double, endUs: Double) async throws -> [String: Any] in
      do {
        return try await AudioEnergy.measure(uri: uri, startUs: startUs, endUs: endUs)
      } catch {
        throw AudioEnergyFailedException(uri).causedBy(error)
      }
    }

    AsyncFunction("extractFrame") { (uri: String, timeUs: Double, maxSize: Int, outputUri: String) async throws -> String in
      do {
        try await ThumbnailGenerator.frame(uri: uri, timeUs: timeUs, maxSize: maxSize, to: resolveMediaURL(outputUri))
        return outputUri
      } catch {
        throw ThumbnailFailedException(uri).causedBy(error)
      }
    }

    AsyncFunction("extractShots") { (uri: String, shots: [VideoShot]) async throws -> Void in
      do {
        try await ShotExtractor.extract(uri: uri, shots: shots)
      } catch {
        throw ThumbnailFailedException(uri).causedBy(error)
      }
    }

    AsyncFunction("renderTextImage") { (textJson: String, frameWidth: Int, frameHeight: Int, outputUri: String) throws -> [String: Any] in
      let json = Data(textJson.utf8)
      TextFonts.register(try? JSONDecoder().decode(TextImageFonts.self, from: json).fonts)
      guard
        let text = try? JSONDecoder().decode(TimelineText.self, from: json),
        let rendered = TextRenderer.render(
          text,
          size: text.maxSize,
          canvas: CGSize(width: frameWidth, height: frameHeight)
        ),
        TextRenderer.writePNG(rendered.image, to: resolveMediaURL(outputUri))
      else { throw TextImageFailedException() }
      return ["uri": outputUri, "width": rendered.image.width, "height": rendered.image.height]
    }

    AsyncFunction("reverseVideo") { [weak self] (uri: String, inUs: Double, outUs: Double, key: String, outputUri: String) async throws -> String in
      do {
        return try await ReverseGenerator.create(uri: uri, inUs: inUs, outUs: outUs, key: key, outputUri: outputUri) { progress in
          self?.sendEvent("onReverseProgress", ["key": key, "progress": progress])
        }
      } catch {
        throw ReverseFailedException(key).causedBy(error)
      }
    }

    AsyncFunction("probeAudio") { (uri: String) async throws -> Double in
      try await AudioProbe.durationUs(uri: uri)
    }

    AsyncFunction("proxyTimestampsMatch") { (source: String, proxy: String) async throws -> Bool in
      try await VideoProbe.matchingTimestamps(source: source, proxy: proxy)
    }

    AsyncFunction("probeVideo") { (uri: String) async throws -> [String: Double] in
      try await VideoProbe.probe(uri: uri)
    }

    AsyncFunction("createCutout") { [weak self] (uri: String, kind: String, inUs: Double, outUs: Double, key: String, outputUri: String) async throws -> [String: Any] in
      guard let self else { throw CutoutFailedException() }
      do {
        return try await self.cutouts.create(uri: uri, kind: kind, inUs: inUs, outUs: outUs, key: key, outputUri: outputUri) { [weak self] progress in
          self?.sendEvent("onCutoutProgress", ["key": key, "progress": progress])
        }
      } catch is CancellationError {
        throw CutoutCancelledException()
      } catch CutoutError.busy {
        throw CutoutBusyException()
      } catch CutoutError.noPerson {
        throw CutoutNoPersonException()
      } catch CutoutError.unsupported {
        throw CutoutUnsupportedException()
      } catch {
        throw CutoutFailedException().causedBy(error)
      }
    }

    AsyncFunction("cancelCutout") { [weak self] () async -> Void in
      guard let self else { return }
      await self.cutouts.cancel()
    }

    AsyncFunction("analyzeMotion") { [weak self] (uri: String, key: String, outputUri: String) async throws -> String in
      guard let self else { throw MotionFailedException() }
      do {
        return try await self.motion.analyze(uri: uri, key: key, outputUri: outputUri) { [weak self] progress in
          self?.sendEvent("onMotionProgress", ["key": key, "progress": progress])
        }
      } catch is CancellationError {
        throw MotionCancelledException()
      } catch {
        throw MotionFailedException().causedBy(error)
      }
    }

    AsyncFunction("cancelMotionAnalysis") { [weak self] (key: String) async -> Void in
      guard let self else { return }
      await self.motion.cancel(key: key)
    }

    AsyncFunction("createProxy") { [weak self] (uri: String, assetId: String) async throws -> String in
      do {
        return try await ProxyGenerator.create(uri: uri, assetId: assetId) { progress in
          self?.sendEvent("onProxyProgress", ["assetId": assetId, "progress": progress])
        }
      } catch {
        throw ProxyFailedException(assetId).causedBy(error)
      }
    }

    AsyncFunction("exportVideo") { [weak self] (timeline: String, options: ExportOptions) async throws -> [String: String] in
      guard let self else { throw ExportFailedException() }
      do {
        return try await self.exporter.export(timelineJson: timeline, options: options) { [weak self] progress in
          self?.sendEvent("onExportProgress", ["progress": progress])
        }
      } catch is CancellationError {
        throw ExportCancelledException()
      } catch TimelineExportError.busy {
        throw ExportBusyException()
      } catch TimelineExportError.empty {
        throw ExportEmptyException()
      } catch TimelineExportError.photosDenied {
        throw ExportPermissionException()
      } catch TimelineExportError.noAudio {
        throw ExportNoAudioException()
      } catch let error as TimelineSchemaError {
        throw UnsupportedTimelineException(error.localizedDescription)
      } catch {
        throw ExportFailedException().causedBy(error)
      }
    }

    AsyncFunction("measureLoudness") { [weak self] (timeline: String) async throws -> [String: Any] in
      guard let self else { throw ExportFailedException() }
      do {
        return try await self.exporter.measureLoudness(timelineJson: timeline) { [weak self] progress in
          self?.sendEvent("onExportProgress", ["progress": progress])
        }
      } catch is CancellationError {
        throw ExportCancelledException()
      } catch TimelineExportError.busy {
        throw ExportBusyException()
      } catch let error as TimelineSchemaError {
        throw UnsupportedTimelineException(error.localizedDescription)
      } catch {
        throw ExportFailedException().causedBy(error)
      }
    }

    AsyncFunction("exportCapabilities") { (uris: [String]) async -> ExportCapabilitiesResult in
      await ExportCapabilities.probe(uris: uris)
    }

    AsyncFunction("packArchive") { [weak self] (entries: [ArchiveEntry], name: String) async throws -> String in
      guard let self else { throw ArchiveFailedException() }
      do {
        return try await self.archive.pack(entries: entries, name: name) { [weak self] progress in
          self?.sendEvent("onArchiveProgress", ["progress": progress])
        }
      } catch {
        throw archiveException(error)
      }
    }

    AsyncFunction("unpackArchive") { [weak self] (uri: String, directory: String) async throws -> [String] in
      guard let self else { throw ArchiveFailedException() }
      do {
        return try await self.archive.unpack(uri: uri, directory: directory) { [weak self] progress in
          self?.sendEvent("onArchiveProgress", ["progress": progress])
        }
      } catch {
        throw archiveException(error)
      }
    }

    AsyncFunction("cancelArchive") { [weak self] () async -> Void in
      guard let self else { return }
      await self.archive.cancel()
    }

    AsyncFunction("cancelExport") { [weak self] () async -> Void in
      guard let self else { return }
      await self.exporter.cancel()
    }

    AsyncFunction("requestSpeechPermission") { () async -> Bool in
      await CaptionTranscriber.requestPermission()
    }

    AsyncFunction("getSpeechLocales") { () async -> [String: Any] in
      await CaptionTranscriber.locales()
    }

    AsyncFunction("downloadSpeechLocale") { (locale: String) async throws in
      do {
        try await CaptionTranscriber.download(locale: locale)
      } catch {
        throw CaptionsLanguageException().causedBy(error)
      }
    }

    AsyncFunction("transcribe") { [weak self] (sources: [CaptionSource], locale: String, options: TranscribeOptions?) async throws -> [[String: Any]] in
      guard let self else { throw CaptionsFailedException() }
      do {
        return try await self.captions.transcribe(sources: sources, locale: locale) { [weak self] progress in
          self?.sendEvent("onCaptionProgress", ["progress": progress])
        }
      } catch is CancellationError {
        throw CaptionsCancelledException()
      } catch CaptionError.busy {
        throw CaptionsBusyException()
      } catch CaptionError.permission {
        throw CaptionsPermissionException()
      } catch CaptionError.language {
        throw CaptionsLanguageException()
      } catch CaptionError.unavailable {
        throw CaptionsUnavailableException()
      } catch {
        throw CaptionsFailedException().causedBy(error)
      }
    }

    AsyncFunction("cancelTranscription") { [weak self] () async -> Void in
      guard let self else { return }
      await self.captions.cancel()
    }

    View(TrimoPreviewView.self) {
      Events("onTimeUpdate", "onPlaybackEnded", "onPlaybackInterrupted", "onTimelineError", "onError", "onTimelineApplied")

      Prop("timeline") { (view: TrimoPreviewView, timeline: String) in
        view.setTimeline(timeline)
      }

      Prop("timelineRevision") { (view: TrimoPreviewView, revision: Int) in
        view.requestedRevision = revision
      }

      AsyncFunction("play") { (view: TrimoPreviewView) in
        MainActor.assumeIsolated { view.play() }
      }
      .runOnQueue(.main)

      AsyncFunction("pause") { (view: TrimoPreviewView) in
        MainActor.assumeIsolated { view.pause() }
      }
      .runOnQueue(.main)

      AsyncFunction("seek") { (view: TrimoPreviewView, timeUs: Double) in
        MainActor.assumeIsolated { view.seek(toUs: timeUs) }
      }
      .runOnQueue(.main)

      AsyncFunction("setScrubbing") { (view: TrimoPreviewView, enabled: Bool) in
        MainActor.assumeIsolated { view.setScrubbing(enabled) }
      }
      .runOnQueue(.main)

      AsyncFunction("setMuted") { (view: TrimoPreviewView, muted: Bool) in
        MainActor.assumeIsolated { view.setMuted(muted) }
      }
      .runOnQueue(.main)

      AsyncFunction("setCrop") { (view: TrimoPreviewView, atUs: Double, left: Double, top: Double, right: Double, bottom: Double) in
        MainActor.assumeIsolated {
          view.setCrop(TimelineCrop(left: left, top: top, right: right, bottom: bottom), atUs: atUs)
        }
      }
      .runOnQueue(.main)

      AsyncFunction("getCurrentTime") { (view: TrimoPreviewView) -> Double in
        MainActor.assumeIsolated { view.currentTimeUs() }
      }
      .runOnQueue(.main)
    }
  }
}

private struct TextImageFonts: Decodable {
  let fonts: [String: String]?
}

final class TextImageFailedException: Exception {
  override var reason: String {
    "Could not render the text"
  }
}

final class ThumbnailFailedException: GenericException<String> {
  override var reason: String {
    "Could not generate thumbnails for '\(param)'"
  }
}

final class VideoProbeException: GenericException<String> {
  override var reason: String {
    "'\(param)' has no video track"
  }
}

final class ProxyFailedException: GenericException<String> {
  override var reason: String {
    "Could not create a proxy for asset '\(param)'"
  }
}

final class BeatDetectionFailedException: GenericException<String> {
  override var reason: String {
    "Could not detect the beats of '\(param)'"
  }
}

final class AudioEnergyFailedException: GenericException<String> {
  override var reason: String {
    "Could not measure the audio of '\(param)'"
  }
}

final class ReverseFailedException: GenericException<String> {
  override var reason: String {
    "Could not reverse '\(param)'"
  }
}

final class ExportFailedException: Exception {
  override var reason: String {
    "Could not export the video"
  }
}

final class UnsupportedTimelineException: GenericException<String> {
  override var reason: String {
    param
  }
}

final class ExportCancelledException: Exception {
  override var reason: String {
    "The export was cancelled"
  }
}

final class ExportBusyException: Exception {
  override var reason: String {
    "An export is already running"
  }
}

final class ExportEmptyException: Exception {
  override var reason: String {
    "The project has no video to export"
  }
}

final class ExportNoAudioException: Exception {
  override var reason: String {
    "The project has no audio to export"
  }
}

private func archiveException(_ error: Error) -> Exception {
  if error is CancellationError { return ArchiveCancelledException() }
  guard let archiveError = error as? ArchiveError else { return ArchiveFailedException().causedBy(error) }
  switch archiveError {
  case .busy: return ArchiveBusyException()
  case .cancelled: return ArchiveCancelledException()
  case .noSpace: return ArchiveNoSpaceException()
  case .invalid: return ArchiveInvalidException()
  }
}

final class ArchiveFailedException: Exception {
  override var reason: String {
    "Could not process the project file"
  }
}

final class ArchiveBusyException: Exception {
  override var reason: String {
    "A project file is already being processed"
  }
}

final class ArchiveCancelledException: Exception {
  override var reason: String {
    "The project file was cancelled"
  }
}

final class ArchiveNoSpaceException: Exception {
  override var reason: String {
    "Not enough free space"
  }
}

final class ArchiveInvalidException: Exception {
  override var reason: String {
    "The file is not a valid Trimo project"
  }
}

final class ExportPermissionException: Exception {
  override var reason: String {
    "Trimo needs permission to add videos to your photo library"
  }
}

final class CaptionsCancelledException: Exception {
  override var reason: String {
    "Caption generation was cancelled"
  }
}

final class CaptionsBusyException: Exception {
  override var reason: String {
    "Captions are already being generated"
  }
}

final class CaptionsPermissionException: Exception {
  override var reason: String {
    "Speech recognition permission was denied"
  }
}

final class CaptionsLanguageException: Exception {
  override var reason: String {
    "On-device speech recognition is not installed for this language"
  }
}

final class CaptionsUnavailableException: Exception {
  override var reason: String {
    "On-device speech recognition is not available"
  }
}

final class CaptionsFailedException: Exception {
  override var reason: String {
    "Could not generate captions"
  }
}

final class CutoutFailedException: Exception {
  override var reason: String {
    "Could not remove the background"
  }
}

final class CutoutCancelledException: Exception {
  override var reason: String {
    "Removing the background was cancelled"
  }
}

final class CutoutBusyException: Exception {
  override var reason: String {
    "A background is already being removed"
  }
}

final class CutoutNoPersonException: Exception {
  override var reason: String {
    "No person was found"
  }
}

final class CutoutUnsupportedException: Exception {
  override var reason: String {
    "Person segmentation is not available on this device"
  }
}

final class MotionFailedException: Exception {
  override var reason: String {
    "Could not analyze the motion of the video"
  }
}

final class MotionCancelledException: Exception {
  override var reason: String {
    "The motion analysis was cancelled"
  }
}
