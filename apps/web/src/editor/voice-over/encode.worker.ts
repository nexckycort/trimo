import {
  AudioSample,
  AudioSampleSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
} from 'mediabunny'
import { directory } from '@/storage/opfs'
import {
  type CapturedPcm,
  type EncoderCommand,
  type EncoderEvent,
  RECORDING_RATE,
} from './recording-protocol'

const BITRATE = 96_000
const post = (event: EncoderEvent) => self.postMessage(event, [])
const session = {
  output: null as Promise<Output | null> | null,
  finalized: null as Promise<void> | null,
}

self.addEventListener('message', ({ data }: MessageEvent<EncoderCommand>) => {
  if (data.type === 'start') {
    session.output = encode(data).catch(() => {
      post({ type: 'failed' })
      return null
    })
    return
  }
  void Promise.resolve(session.output)
    .then((output) => session.finalized ?? output?.cancel())
    .catch(() => undefined)
    .finally(() => post({ type: 'cancelled' }))
})

async function encode(request: Extract<EncoderCommand, { type: 'start' }>) {
  const config = {
    bitrate: BITRATE,
    sampleRate: RECORDING_RATE,
    numberOfChannels: 1,
  }
  const supported = (codec: string) =>
    AudioEncoder.isConfigSupported({ ...config, codec }).then(
      (result) => result.supported,
      () => false
    )
  const codec = (await supported('mp4a.40.2'))
    ? 'aac'
    : (await supported('opus'))
      ? 'opus'
      : null
  if (!codec) throw new Error('Missing audio encoder')
  const file = await (
    await directory('media')
  ).getFileHandle(request.filename, { create: true })
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: false }),
    target: new StreamTarget(await file.createWritable(), {
      chunked: true,
      chunkSize: 256 * 1024,
    }),
  })
  const audio = new AudioSampleSource({ codec, bitrate: BITRATE })
  output.addAudioTrack(audio)
  await output.start()

  let frame = 0
  let pending = Promise.resolve()
  request.port.addEventListener(
    'message',
    ({ data }: MessageEvent<CapturedPcm>) => {
      pending = pending.then(async () => {
        if (data.type === 'end') {
          request.port.close()
          session.finalized = output.finalize()
          await session.finalized
          post({
            type: 'saved',
            durationUs: Math.round((frame * 1e6) / RECORDING_RATE),
          })
          return
        }
        using sample = new AudioSample({
          data: data.pcm.subarray(0, data.frames),
          format: 'f32',
          numberOfChannels: 1,
          sampleRate: RECORDING_RATE,
          timestamp: frame / RECORDING_RATE,
        })
        frame += data.frames
        await audio.add(sample)
      })
      void pending.catch(() => post({ type: 'failed' }))
    }
  )
  request.port.start()
  post({ type: 'ready' })
  return output
}
