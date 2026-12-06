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
  const audios = await Promise.all(request.sources.map(decodeMono))
  const total = audios.reduce(
    (sum, audio) =>
      sum +
      whisperChunkCount(
        audio.length,
        WHISPER_RATE,
        CHUNK_SECONDS,
        STRIDE_SECONDS
      ),
    0
  )
  const done = { chunks: 0 }
  const transcriber = await load(request.device, () => {})
  const streamer = new ChunkStreamer(transcriber.tokenizer, () => {
    done.chunks++
    post({ type: 'progress', progress: done.chunks / total })
  })
  const segments = []
  for (const [index, audio] of audios.entries()) {
    const source = request.sources[index]!
    if (audio.length < WHISPER_RATE / 10) continue
    // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- one model transcribes one clip at a time
    const output = await transcriber(audio, {
      ...(request.language === 'auto' ? {} : { language: request.language }),
      task: 'transcribe',
      return_timestamps: 'word',
      chunk_length_s: CHUNK_SECONDS,
      stride_length_s: STRIDE_SECONDS,
      streamer,
    })
    const result = Array.isArray(output) ? output[0] : output
    const segment = toCaptionSegment(result?.chunks ?? [], source)
    if (segment) segments.push(segment)
  }
  await transcriber.dispose()
  return { type: 'transcribed', segments }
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
    if (!track || !(await track.canDecode())) return new Float32Array()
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
      cursorS += (span.silence + span.skip + span.take) / sample.sampleRate
      sample.close()
    }
    return resampler.finish()
  } finally {
    input.dispose()
  }
}
