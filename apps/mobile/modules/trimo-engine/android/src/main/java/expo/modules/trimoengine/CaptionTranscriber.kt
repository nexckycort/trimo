package expo.modules.trimoengine

import android.Manifest
import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.Process
import android.speech.RecognitionListener
import android.speech.RecognitionPart
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.annotation.RequiresApi
import expo.modules.interfaces.permissions.Permissions
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CancellationException
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ExecutionException
import kotlin.concurrent.thread

class CaptionSource : Record {
  @Field val uri: String = ""
  @Field val inUs: Double = 0.0
  @Field val outUs: Double = 0.0
  @Field val offsetUs: Double = 0.0
}

class TranscribeOptions : Record {
  @Field val exactWordEnds: Boolean = false
}

class CaptionTranscriber(
  private val context: Context,
  private val onProgress: (progress: Double) -> Unit,
) {
  private val handler = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  @Volatile private var cancelled = false
  @Volatile private var running = false
  @Volatile private var pending: SessionListener? = null

  fun requestPermission(permissions: Permissions?, promise: Promise) {
    val permission = Manifest.permission.RECORD_AUDIO
    if (permissions == null) return promise.resolve(false)
    permissions.askForPermissions({ result ->
      promise.resolve(result[permission]?.status == PermissionsStatus.GRANTED)
    }, permission)
  }

  fun locales(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
      return promise.resolve(mapOf("available" to false, "installed" to emptyList<String>(), "downloadable" to emptyList<String>()))
    }
    handler.post {
      recognizer().checkRecognitionSupport(intent(null), context.mainExecutor, object : RecognitionSupportCallback {
        override fun onSupportResult(support: RecognitionSupport) {
          promise.resolve(
            mapOf(
              "available" to true,
              "installed" to support.installedOnDeviceLanguages,
              "downloadable" to (support.supportedOnDeviceLanguages + support.pendingOnDeviceLanguages).distinct(),
            ),
          )
        }

        override fun onError(error: Int) {
          promise.resolve(mapOf("available" to true, "installed" to emptyList<String>(), "downloadable" to emptyList<String>()))
        }
      })
    }
  }

  fun download(locale: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) return
    handler.post { recognizer().triggerModelDownload(intent(locale)) }
  }

  fun transcribe(sources: List<CaptionSource>, locale: String, exactWordEnds: Boolean, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
      return promise.reject("ERR_CAPTIONS_UNAVAILABLE", "On-device speech recognition is not available", null)
    }
    if (running) return promise.reject("ERR_CAPTIONS_BUSY", "Captions are already being generated", null)
    running = true
    cancelled = false
    thread(name = "TrimoCaptions") {
      Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
      val result = runCatching { transcribeAll(sources, locale, exactWordEnds) }
      running = false
      result
        .onSuccess { if (cancelled) cancelledReject(promise) else promise.resolve(it) }
        .onFailure { error ->
          when {
            cancelled -> cancelledReject(promise)
            error is CaptionFailure -> promise.reject(error.code, error.message, null)
            else -> promise.reject("ERR_CAPTIONS_FAILED", error.message, error)
          }
        }
    }
  }

  fun cancel() {
    cancelled = true
    pending?.fail(CancellationException())
    handler.post { recognizer?.cancel() }
  }

  fun release() {
    cancel()
    handler.post {
      recognizer?.destroy()
      recognizer = null
    }
  }

  @RequiresApi(Build.VERSION_CODES.TIRAMISU)
  private fun transcribeAll(sources: List<CaptionSource>, locale: String, exactWordEnds: Boolean): List<Map<String, Any>> {
    val totalUs = sources.sumOf { (it.outUs - it.inUs).coerceAtLeast(0.0) }.coerceAtLeast(1.0)
    var doneUs = 0.0
    val segments = mutableListOf<Map<String, Any>>()
    for (source in sources) {
      SpeechAudio.decode(context, source.uri, source.inUs.toLong(), source.outUs.toLong(), { cancelled }) { chunk ->
        if (!chunk.isSilent()) {
          segments += toSegments(recognize(chunk, locale), chunk, source.offsetUs.toLong(), exactWordEnds)
        }
        doneUs += chunk.durationUs
        onProgress((doneUs / totalUs).coerceAtMost(1.0))
      }
      if (cancelled) return emptyList()
    }
    return segments
  }

  @RequiresApi(Build.VERSION_CODES.TIRAMISU)
  private fun recognize(chunk: SpeechChunk, locale: String): List<Recognized> {
    if (cancelled) return emptyList()
    val future = CompletableFuture<List<Recognized>>()
    val pipe = ParcelFileDescriptor.createPipe()
    val session = SessionListener(future, pipe[0])
    pending = session
    val intent = intent(locale).apply {
      putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0])
      putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
      putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
      putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, SPEECH_SAMPLE_RATE)
      putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
      putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        putExtra(RecognizerIntent.EXTRA_REQUEST_WORD_TIMING, true)
      }
    }
    handler.post {
      val current = recognizer()
      current.setRecognitionListener(session)
      current.startListening(intent)
    }
    thread(name = "TrimoCaptionsAudio") { write(chunk.samples, pipe[1]) }
    return try {
      future.get()
    } catch (error: ExecutionException) {
      throw error.cause ?: error
    } finally {
      pending = null
    }
  }

  private fun write(samples: ShortArray, sink: ParcelFileDescriptor) {
    val bytes = ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
    bytes.asShortBuffer().put(samples)
    // The recognizer closes its end when a session fails early, which surfaces here as a broken pipe.
    try {
      ParcelFileDescriptor.AutoCloseOutputStream(sink).use {
        for (start in 0 until bytes.capacity() step FEED_BYTES) {
          it.write(bytes.array(), start, minOf(FEED_BYTES, bytes.capacity() - start))
          Thread.sleep(FEED_PAUSE_MS)
        }
      }
    } catch (_: IOException) {
    }
  }

  private fun recognizer(): SpeechRecognizer =
    recognizer ?: SpeechRecognizer.createOnDeviceSpeechRecognizer(context).also {
      it.setRecognitionListener(SessionListener(CompletableFuture(), null))
      recognizer = it
    }

  private fun intent(locale: String?) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
    if (locale != null) putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
  }

  private fun cancelledReject(promise: Promise) =
    promise.reject("ERR_CAPTIONS_CANCELLED", "Caption generation was cancelled", null)

  private fun toSegments(results: List<Recognized>, chunk: SpeechChunk, offsetUs: Long, exactWordEnds: Boolean): List<Map<String, Any>> {
    val chunkStartUs = offsetUs + chunk.startUs
    val chunkEndUs = chunkStartUs + chunk.durationUs
    val totalChars = results.sumOf { it.text.length }.coerceAtLeast(1)
    var charsBefore = 0
    return results.mapIndexed { resultIndex, result ->
      val startUs = chunkStartUs + chunk.durationUs * charsBefore / totalChars
      charsBefore += result.text.length
      val endUs = chunkStartUs + chunk.durationUs * charsBefore / totalChars
      val nextResultUs = results.getOrNull(resultIndex + 1)?.words?.firstOrNull()?.let { chunkStartUs + it.second * 1000 }
      val words = result.words.mapIndexed { index, (text, offsetMs) ->
        val wordStartUs = chunkStartUs + offsetMs * 1000
        val nextUs = result.words.getOrNull(index + 1)?.let { chunkStartUs + it.second * 1000 }
        val lastEndUs = if (exactWordEnds) nextResultUs ?: wordStartUs else minOf(chunkEndUs, wordStartUs + LAST_WORD_US)
        mapOf(
          "text" to text,
          "startUs" to wordStartUs.toDouble(),
          "endUs" to (nextUs ?: lastEndUs).toDouble(),
        )
      }
      mapOf(
        "text" to result.text,
        "startUs" to (words.firstOrNull()?.get("startUs") ?: startUs.toDouble()),
        "endUs" to (words.lastOrNull()?.get("endUs") ?: endUs.toDouble()),
        "words" to words,
      )
    }
  }

  private inner class SessionListener(
    private val future: CompletableFuture<List<Recognized>>,
    private val source: ParcelFileDescriptor?,
  ) : RecognitionListener {
    private val results = mutableListOf<Recognized>()

    override fun onSegmentResults(segmentResults: Bundle) = collect(segmentResults)

    override fun onEndOfSegmentedSession() = finish()

    override fun onResults(bundle: Bundle) {
      collect(bundle)
      finish()
    }

    override fun onError(error: Int) {
      when (error) {
        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> finish()
        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
          fail(CaptionFailure("ERR_CAPTIONS_LANGUAGE", "The speech language pack is not installed"))
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
          fail(CaptionFailure("ERR_CAPTIONS_PERMISSION", "Speech recognition permission was denied"))
        else -> fail(CaptionFailure("ERR_CAPTIONS_FAILED", "Speech recognition failed with error $error"))
      }
    }

    private fun collect(bundle: Bundle) {
      val text = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()
      if (text.isNullOrEmpty()) return
      results += Recognized(text, words(bundle))
    }

    private fun words(bundle: Bundle): List<Pair<String, Long>> {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return emptyList()
      val parts = bundle.getParcelableArrayList(SpeechRecognizer.RECOGNITION_PARTS, RecognitionPart::class.java)
        ?: return emptyList()
      if (parts.size > 1 && parts.all { it.timestampMillis == 0L }) return emptyList()
      return parts.map { (it.formattedText ?: it.rawText).trim() to it.timestampMillis }.filter { it.first.isNotEmpty() }
    }

    private fun finish() {
      source?.close()
      future.complete(results.toList())
    }

    fun fail(error: Exception) {
      source?.close()
      future.completeExceptionally(error)
    }

    override fun onReadyForSpeech(params: Bundle?) {}
    override fun onBeginningOfSpeech() {}
    override fun onRmsChanged(rmsdB: Float) {}
    override fun onBufferReceived(buffer: ByteArray?) {}
    override fun onEndOfSpeech() {}
    override fun onPartialResults(partialResults: Bundle?) {}
    override fun onEvent(eventType: Int, params: Bundle?) {}
  }

  private class CaptionFailure(val code: String, message: String) : Exception(message)

  private class Recognized(val text: String, val words: List<Pair<String, Long>>)

  private companion object {
    const val LAST_WORD_US = 600_000L
    const val FEED_BYTES = SPEECH_SAMPLE_RATE / 10 * 2
    // The on-device recognizer skips phrases when audio arrives all at once; 4x real time keeps them.
    const val FEED_PAUSE_MS = 25L
  }
}
