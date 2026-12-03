import ExpoModulesCore

public final class TrimoEngineModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TrimoEngine")

    Events("onProxyProgress")

    AsyncFunction("generateThumbnails") { (uri: String, timesUs: [Double], maxSize: Int) async throws -> [String] in
      do {
        return try await ThumbnailGenerator.generate(uri: uri, timesUs: timesUs, maxSize: maxSize)
      } catch {
        throw ThumbnailFailedException(uri).causedBy(error)
      }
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

final class ProxyFailedException: GenericException<String> {
  override var reason: String {
    "Could not create a proxy for asset '\(param)'"
  }
}
