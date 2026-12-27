package expo.modules.trimoengine

import android.graphics.Bitmap
import android.net.Uri
import android.os.Process
import expo.modules.kotlin.Promise
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.withContext
import org.json.JSONObject

class TrimoEngineModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val thumbnails by lazy { ThumbnailGenerator(context.applicationContext) }

  private val thumbnailQueue = lazy<ExecutorService> {
    Executors.newSingleThreadExecutor { task ->
      Thread({
        Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
        task.run()
      }, "TrimoThumbnails")
    }
  }

  private val proxyMetadata by lazy { ProxyMetadata(File(context.filesDir, "proxies")) }

  private val proxies = lazy {
    ProxyGenerator(context.applicationContext) { assetId, progress ->
      sendEvent("onProxyProgress", mapOf("assetId" to assetId, "progress" to progress))
    }
  }

  private val reverser = lazy {
    ReverseGenerator(context.applicationContext) { key, progress ->
      sendEvent("onReverseProgress", mapOf("key" to key, "progress" to progress))
    }
  }

  private val cutouts = lazy {
    CutoutGenerator(context.applicationContext) { key, progress ->
      sendEvent("onCutoutProgress", mapOf("key" to key, "progress" to progress))
    }
  }

  private val motion = lazy {
    MotionAnalyzer(context.applicationContext) { key, progress ->
      sendEvent("onMotionProgress", mapOf("key" to key, "progress" to progress))
    }
  }

  private val exporter = lazy {
    TimelineExporter(context.applicationContext, { appContext.currentActivity }) { progress ->
      sendEvent("onExportProgress", mapOf("progress" to progress))
    }
  }

  private val captions = lazy {
    CaptionTranscriber(context.applicationContext) { progress ->
      sendEvent("onCaptionProgress", mapOf("progress" to progress))
    }
  }

  private val archive = lazy {
    ProjectArchive(context.applicationContext) { progress ->
      sendEvent("onArchiveProgress", mapOf("progress" to progress))
    }
  }

  private val gallery by lazy { GalleryMedia(context.applicationContext) }

  private lateinit var galleryLauncher: AppContextActivityResultLauncher<PickMediaOptions, List<String>>

  override fun definition() = ModuleDefinition {
    Name("TrimoEngine")

    Events("onProxyProgress", "onExportProgress", "onBeatProgress", "onReverseProgress", "onCutoutProgress", "onMotionProgress", "onCaptionProgress", "onArchiveProgress")

    OnCreate {
      appContext.reactContext?.applicationContext?.assets?.let(TextFonts::install)
    }

    Function("traceBegin") { name: String -> EngineTrace.begin(name) }

    Function("traceEnd") { name: String -> EngineTrace.end(name) }

    Function("reportFullyDrawn") {
      appContext.currentActivity?.reportFullyDrawn()
      PreviewStartup.warm(context.applicationContext, thumbnailQueue.value)
    }

    RegisterActivityContracts {
      galleryLauncher = registerForActivityResult(GalleryContract()) { _, _ -> }
    }

    AsyncFunction("pickMedia") Coroutine { options: PickMediaOptions ->
      withContext(Dispatchers.IO) {
        galleryLauncher.launch(options).chunked(PARALLEL_READS).flatMap { picked ->
          picked.map { async { gallery.describe(it, options) } }.awaitAll()
        }
      }
    }

    AsyncFunction("importMedia") Coroutine { uris: List<String>, copyDirectory: String ->
      withContext(Dispatchers.IO) { uris.map { gallery.import(it, copyDirectory) } }
    }

    AsyncFunction("unreadableMedia") { uris: List<String> -> gallery.unreadable(uris) }

    AsyncFunction("keptMedia") { gallery.kept() }

    AsyncFunction("releaseMedia") { uris: List<String> -> gallery.release(uris) }

    AsyncFunction("generateThumbnails") { uri: String, timesUs: List<Double>, maxSize: Int, promise: Promise ->
      val generator = thumbnails
      thumbnailQueue.value.execute {
        runCatching { generator.generate(uri, timesUs, maxSize) }
          .onSuccess { promise.resolve(it) }
          .onFailure { promise.reject("ERR_THUMBNAILS", it.withCauses(), it) }
      }
    }

    AsyncFunction("detectBeats") { uri: String, startUs: Double, endUs: Double, promise: Promise ->
      val applicationContext = context.applicationContext
      thumbnailQueue.value.execute {
        runCatching {
          BeatDetector.detect(applicationContext, uri, startUs.toLong(), endUs.toLong()) { progress ->
            sendEvent("onBeatProgress", mapOf("progress" to progress))
          }
        }
          .onSuccess { promise.resolve(it) }
          .onFailure { promise.reject("ERR_BEATS", it.withCauses(), it) }
      }
    }

    AsyncFunction("measureAudioEnergy") { uri: String, startUs: Double, endUs: Double, promise: Promise ->
      val applicationContext = context.applicationContext
      thumbnailQueue.value.execute {
        runCatching { AudioEnergy.measure(applicationContext, uri, startUs.toLong(), endUs.toLong()) }
          .onSuccess { promise.resolve(it) }
          .onFailure { promise.reject("ERR_AUDIO_ENERGY", it.withCauses(), it) }
      }
    }

    AsyncFunction("extractFrame") { uri: String, timeUs: Double, maxSize: Int, outputUri: String, promise: Promise ->
      val generator = thumbnails
      val output = MediaSize.fileOf(outputUri)
      thumbnailQueue.value.execute {
        runCatching { generator.frame(uri, timeUs.toLong(), maxSize, output) }
          .onSuccess { promise.resolve(outputUri) }
          .onFailure { promise.reject("ERR_FRAME", it.withCauses(), it) }
      }
    }

    AsyncFunction("extractShots") Coroutine { uri: String, shots: List<VideoShot> ->
      withContext(Dispatchers.IO) { ShotExtractor(context.applicationContext, thumbnails).extract(uri, shots) }
    }

    AsyncFunction("renderTextImage") { textJson: String, frameWidth: Int, frameHeight: Int, outputUri: String, promise: Promise ->
      val output = MediaSize.fileOf(outputUri)
      thumbnailQueue.value.execute {
        runCatching {
          val json = JSONObject(textJson)
          TextFonts.register(json.optJSONObject("fonts"))
          val bitmap = renderText(EngineText.parse(json), frameWidth, frameHeight).bitmap
          output.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
          mapOf("uri" to outputUri, "width" to bitmap.width, "height" to bitmap.height)
        }
          .onSuccess { promise.resolve(it) }
          .onFailure { promise.reject("ERR_TEXT_IMAGE", it.withCauses(), it) }
      }
    }

    AsyncFunction("reverseVideo") { uri: String, inUs: Double, outUs: Double, key: String, outputUri: String, promise: Promise ->
      reverser.value.reverse(uri, inUs.toLong(), outUs.toLong(), key, outputUri, promise)
    }

    AsyncFunction("createCutout") { uri: String, kind: String, inUs: Double, outUs: Double, key: String, outputUri: String, promise: Promise ->
      cutouts.value.create(uri, kind == "image", inUs.toLong(), outUs.toLong(), key, outputUri, promise)
    }

    AsyncFunction("cancelCutout") {
      if (cutouts.isInitialized()) cutouts.value.cancel()
    }

    AsyncFunction("analyzeMotion") { uri: String, key: String, outputUri: String, promise: Promise ->
      motion.value.analyze(uri, key, outputUri, promise)
    }

    AsyncFunction("cancelMotionAnalysis") { key: String? ->
      if (motion.isInitialized()) motion.value.cancel(key)
    }

    AsyncFunction("probeAudio") { uri: String ->
      AudioProbe.durationUs(context.applicationContext, uri)
    }

    AsyncFunction("probeVideo") { uri: String ->
      val probe = VideoProbe.probe(context.applicationContext, uri)
      val parsed = Uri.parse(uri)
      if (parsed.scheme == "file") parsed.path?.let {
        proxyMetadata.remember(File(it), probe.getValue("durationUs").toLong())
      }
      probe
    }

    Function("cachedProxy") { id: String, durationUs: Double ->
      proxyMetadata.cached(id, durationUs.toLong())?.let { Uri.fromFile(it).toString() }
    }

    AsyncFunction("createProxy") { uri: String, assetId: String, promise: Promise ->
      proxies.value.create(uri, assetId, promise)
    }

    AsyncFunction("exportVideo") { timeline: String, options: ExportOptions, promise: Promise ->
      exporter.value.export(timeline, options, appContext.permissions, promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("measureLoudness") { timeline: String, promise: Promise ->
      exporter.value.measureLoudness(timeline, promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("exportCapabilities") { uris: List<String> ->
      ExportCapabilities.probe(context.applicationContext, uris)
    }

    AsyncFunction("sourceFormats") { uris: List<String> ->
      ExportCapabilities.sourceFormats(context.applicationContext, uris)
    }

    AsyncFunction("packArchive") { entries: List<ArchiveEntry>, name: String, promise: Promise ->
      archive.value.pack(entries, name, promise)
    }

    AsyncFunction("unpackArchive") { uri: String, directory: String, promise: Promise ->
      archive.value.unpack(uri, directory, promise)
    }

    AsyncFunction("cancelArchive") {
      if (archive.isInitialized()) archive.value.cancel()
    }

    AsyncFunction("cancelExport") {
      if (exporter.isInitialized()) exporter.value.cancel()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("requestSpeechPermission") { promise: Promise ->
      captions.value.requestPermission(appContext.permissions, promise)
    }

    AsyncFunction("getSpeechLocales") { promise: Promise ->
      captions.value.locales(promise)
    }

    AsyncFunction("downloadSpeechLocale") { locale: String ->
      captions.value.download(locale)
    }

    AsyncFunction("transcribe") { sources: List<CaptionSource>, locale: String, options: TranscribeOptions?, promise: Promise ->
      captions.value.transcribe(sources, locale, options?.exactWordEnds ?: false, promise)
    }

    AsyncFunction("cancelTranscription") {
      if (captions.isInitialized()) captions.value.cancel()
    }

    OnDestroy {
      if (captions.isInitialized()) captions.value.release()
      if (exporter.isInitialized()) exporter.value.release()
      if (proxies.isInitialized()) proxies.value.release()
      if (reverser.isInitialized()) reverser.value.release()
      if (cutouts.isInitialized()) cutouts.value.release()
      if (motion.isInitialized()) motion.value.release()
      if (archive.isInitialized()) archive.value.cancel()
      if (thumbnailQueue.isInitialized()) thumbnailQueue.value.shutdownNow()
    }

    View(TrimoPreviewView::class) {
      Events("onTimeUpdate", "onPlaybackEnded", "onTimelineError", "onError", "onTimelineApplied")

      Prop("timeline") { view: TrimoPreviewView, timeline: String ->
        view.setTimeline(timeline)
      }

      Prop("timelineRevision") { view: TrimoPreviewView, revision: Int ->
        view.timelineRevision = revision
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

      AsyncFunction("setMuted") { view: TrimoPreviewView, muted: Boolean ->
        view.setMuted(muted)
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("setCrop") { view: TrimoPreviewView, atUs: Double, left: Float, top: Float, right: Float, bottom: Float ->
        view.liveCrop.set(atUs.toLong(), floatArrayOf(left, top, right, bottom))
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("getCurrentTime") { view: TrimoPreviewView ->
        view.getCurrentTimeUs()
      }.runOnQueue(Queues.MAIN)

      OnViewDestroys { view: TrimoPreviewView ->
        view.release()
      }
    }
  }

  private companion object {
    const val PARALLEL_READS = 4
  }
}
