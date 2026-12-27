import {
  env,
  ModelRegistry,
  pipeline,
  type PreTrainedTokenizer,
  type ProgressInfo,
  TextStreamer,
} from '@huggingface/transformers'
import { US_PER_SECOND } from '@trimo/core'
import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from 'mediabunny'
import { alignSample, createMonoResampler, WHISPER_RATE } from './resample'
import {
  WHISPER_DTYPES,
  WHISPER_MODEL,
  type WhisperDevice,
  type WhisperReply,
  type WhisperRequest,
  type WhisperSource,
} from './whisper-protocol'
import { toCaptionSegment, whisperChunkCount } from './whisper-words'

env.allowLocalModels = false

const CHUNK_SECONDS = 30
const STRIDE_SECONDS = 5
const TASK = 'automatic-speech-recognition'

const post = (reply: WhisperReply) => postMessage(reply)

self.addEventListener('message', (event: MessageEvent<WhisperRequest>) => {
  void handle(event.data).then(post, () => post({ type: 'failed' }))
})

const handle = async (request: WhisperRequest): Promise<WhisperReply> => {
  const options = {
    device: request.device,
    dtype: WHISPER_DTYPES[request.device],
  }
  if (request.type === 'check')
    return {
      type: 'checked',
      cached: await ModelRegistry.is_pipeline_cached(
        TASK,
        WHISPER_MODEL,
        options
      ),
    }
  if (request.type === 'remove') {
    await ModelRegistry.clear_pipeline_cache(TASK, WHISPER_MODEL, options)
    return { type: 'removed' }
  }
  if (request.type === 'download') {
    const transcriber = await load(request.device, (progress) =>
      post({ type: 'progress', progress })
    )
    await transcriber.dispose()
    return { type: 'downloaded' }
  }
  const jobs = request.sources.map((source) => ({
    source,
    chunks: whisperChunkCount(
      Math.round(((source.outUs - source.inUs) * WHISPER_RATE) / US_PER_SECOND),
      WHISPER_RATE,
      CHUNK_SECONDS,
      STRIDE_SECONDS
    ),
  }))
  const total = jobs.reduce((sum, job) => sum + job.chunks, 0)
  const done = { chunks: 0, limit: 0, previous: 0 }
  const progress = (chunks: number) =>
    post({ type: 'progress', progress: total === 0 ? 0 : chunks / total })
  const transcriber = await load(request.device, () => {})
  const streamer = new ChunkStreamer(transcriber.tokenizer, () => {
    done.chunks++
    progress(Math.min(done.chunks, done.limit))
  })
  const segments = []
  try {
    for (const job of jobs) {
      done.chunks = done.previous
      done.limit = done.previous + job.chunks
      // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- decoding all clips at once retains their PCM for the whole run
      const audio = await decodeMono(job.source)
      if (audio.length >= WHISPER_RATE / 10) {
        // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- one model transcribes one clip at a time
        const output = await transcriber(audio, {
          ...(request.language === 'auto'
            ? {}
            : { language: request.language }),
          task: 'transcribe',
          return_timestamps: 'word',
          chunk_length_s: CHUNK_SECONDS,
          stride_length_s: STRIDE_SECONDS,
          streamer,
        })
        const result = Array.isArray(output) ? output[0] : output
        const segment = toCaptionSegment(
          result?.chunks ?? [],
          job.source,
          request.exactWordEnds
        )
        if (segment) segments.push(segment)
      }
      done.previous = done.limit
      progress(done.previous)
    }
    return { type: 'transcribed', segments }
  } finally {
    await transcriber.dispose()
  }
}

const load = (device: WhisperDevice, onProgress: (progress: number) => void) =>
  pipeline(TASK, WHISPER_MODEL, {
    device,
    dtype: WHISPER_DTYPES[device],
    progress_callback: (info: ProgressInfo) => {
      if (info.status === 'progress_total') onProgress(info.progress / 100)
    },
  })

class ChunkStreamer extends TextStreamer {
  readonly onChunk: () => void

  constructor(tokenizer: PreTrainedTokenizer, onChunk: () => void) {
    super(tokenizer)
    this.onChunk = onChunk
  }

  override put() {}

  override end() {
    this.onChunk()
  }
}

const decodeMono = async (source: WhisperSource) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(source.file),
  })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) return new Float32Array()
    if (!(await track.canDecode())) throw new Error('Unsupported audio codec')
    const startS = source.inUs / US_PER_SECOND
    const endS = source.outUs / US_PER_SECOND
    const resampler = createMonoResampler(track.sampleRate, WHISPER_RATE)
    let cursorS = startS
    for await (const sample of new AudioSampleSink(track).samples(
      startS,
      endS
    )) {
      const span = alignSample(
        {
          timestampS: sample.timestamp,
          frames: sample.numberOfFrames,
          rate: sample.sampleRate,
        },
        cursorS,
        endS
      )
      resampler.silence(span.silence)
      const channels = Array.from(
        { length: sample.numberOfChannels },
        (_, plane) => {
          const data = new Float32Array(sample.numberOfFrames)
          sample.copyTo(data, { planeIndex: plane, format: 'f32-planar' })
          return data.subarray(span.skip, span.skip + span.take)
        }
      )
      resampler.push(channels, span.take)
      cursorS = span.nextCursorS
      sample.close()
    }
    return resampler.finish()
  } finally {
    input.dispose()
  }
}
