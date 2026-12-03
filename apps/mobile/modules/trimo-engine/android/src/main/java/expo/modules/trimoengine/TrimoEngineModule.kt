package expo.modules.trimoengine

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrimoEngineModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TrimoEngine")

    AsyncFunction("generateThumbnails") { uri: String, timesUs: List<Double>, maxSize: Int ->
      ThumbnailGenerator(context).generate(uri, timesUs, maxSize)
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

      AsyncFunction("getCurrentTime") { view: TrimoPreviewView ->
        view.getCurrentTimeUs()
      }.runOnQueue(Queues.MAIN)

      OnViewDestroys { view: TrimoPreviewView ->
        view.release()
      }
    }
  }
}
