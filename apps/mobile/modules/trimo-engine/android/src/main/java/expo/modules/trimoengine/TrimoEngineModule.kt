package expo.modules.trimoengine

import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrimoEngineModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val proxies = lazy {
    ProxyGenerator(context.applicationContext) { assetId, progress ->
      sendEvent("onProxyProgress", mapOf("assetId" to assetId, "progress" to progress))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("TrimoEngine")

    Events("onProxyProgress")

    AsyncFunction("generateThumbnails") { uri: String, timesUs: List<Double>, maxSize: Int ->
      ThumbnailGenerator(context).generate(uri, timesUs, maxSize)
    }

    AsyncFunction("createProxy") { uri: String, assetId: String, promise: Promise ->
      proxies.value.create(uri, assetId, promise)
    }

    OnDestroy {
      if (proxies.isInitialized()) proxies.value.release()
    }

    View(TrimoPreviewView::class) {
      Events("onTimeUpdate", "onPlaybackEnded")

      Prop("timeline") { view: TrimoPreviewView, timeline: String ->
        view.setTimeline(timeline)
      }

      AsyncFunction("play") { view: TrimoPreviewView ->
        view.play()
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("pause") { view: TrimoPreviewView ->
        view.pause()
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("seek") { view: TrimoPreviewView, timeUs: Double ->
        view.seek(timeUs)
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("setScrubbing") { view: TrimoPreviewView, enabled: Boolean ->
        view.setScrubbing(enabled)
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("getCurrentTime") { view: TrimoPreviewView ->
        view.getCurrentTimeUs()
      }.runOnQueue(Queues.MAIN)

      OnViewDestroys { view: TrimoPreviewView ->
        view.release()
      }
    }
  }
}
