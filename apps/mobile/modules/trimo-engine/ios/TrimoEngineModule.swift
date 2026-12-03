import ExpoModulesCore

public final class TrimoEngineModule: Module {
  @MainActor private lazy var exporter = TimelineExporter()

  public func definition() -> ModuleDefinition {
    Name("TrimoEngine")

    Events("onProxyProgress", "onExportProgress", "onBeatProgress", "onReverseProgress")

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

    AsyncFunction("extractFrame") { (uri: String, timeUs: Double, maxSize: Int, outputUri: String) async throws -> String in
      do {
        try await ThumbnailGenerator.frame(uri: uri, timeUs: timeUs, maxSize: maxSize, to: resolveMediaURL(outputUri))
        return outputUri
      } catch {
        throw ThumbnailFailedException(uri).causedBy(error)
      }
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

    AsyncFunction("probeVideo") { (uri: String) async throws -> [String: Double] in
      try await VideoProbe.probe(uri: uri)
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
      } catch {
        throw ExportFailedException().causedBy(error)
      }
    }

    AsyncFunction("cancelExport") { [weak self] () async -> Void in
      guard let self else { return }
      await self.exporter.cancel()
    }

    View(TrimoPreviewView.self) {
      Events("onTimeUpdate", "onPlaybackEnded")

      Prop("timeline") { (view: TrimoPreviewView, timeline: String) in
        view.setTimeline(timeline)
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

      AsyncFunction("getCurrentTime") { (view: TrimoPreviewView) -> Double in
        MainActor.assumeIsolated { view.currentTimeUs() }
      }
      .runOnQueue(.main)
    }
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

final class ExportPermissionException: Exception {
  override var reason: String {
    "Trimo needs permission to add videos to your photo library"
  }
}
