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
  type EncoderEvent,
  type EncoderStart,
  RECORDING_RATE,
} from './recording-protocol'

const BITRATE = 96_000
const post = (event: EncoderEvent) => self.postMessage(event, [])

self.addEventListener(
  'message',
  ({ data }: MessageEvent<EncoderStart>) => {
    void encode(data).catch(() => post({ type: 'failed' }))
  },
  { once: true }
)

async function encode(request: EncoderStart) {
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
  const filename = `${request.id}.m4a`
  post({ type: 'path', uri: `media/${filename}` })
  const file = await (
    await directory('media')
  ).getFileHandle(filename, { create: true })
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
          await output.finalize()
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
}
