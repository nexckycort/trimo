import {
  type AudioEncodingConfig,
  AudioSampleSource,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
} from 'mediabunny'
import type { MediaSize } from './protocol.ts'

const KEY_INTERVAL = 8

export const avcCodec = (size: MediaSize) => {
  const macroblocks = Math.ceil(size.width / 16) * Math.ceil(size.height / 16)
  return macroblocks <= 8_704 ? 'avc1.42e02a' : 'avc1.42e033'
}

export const fitMedia = (
  width: number,
  height: number,
  limit: number,
  alignment = 2
) => {
  const scale = Math.min(1, limit / Math.max(width, height))
  return {
    width: Math.max(
      alignment,
      Math.floor((width * scale) / alignment) * alignment
    ),
    height: Math.max(
      alignment,
      Math.floor((height * scale) / alignment) * alignment
    ),
  }
}

export async function encodeAvc(
  handle: FileSystemFileHandle,
  size: MediaSize,
  bitrate: number,
  audioConfig: AudioEncodingConfig | undefined,
  signal: AbortSignal,
  render: (
    context: OffscreenCanvasRenderingContext2D,
    frame: (timestampUs: number, durationUs: number) => Promise<void>,
    audio: AudioSampleSource | null
  ) => Promise<void>
) {
  const codec = avcCodec(size)
  const hardware = await VideoEncoder.isConfigSupported({
    codec,
    ...size,
    bitrate,
    latencyMode: 'quality',
    avc: { format: 'avc' },
    hardwareAcceleration: 'prefer-hardware',
  })
  if (hardware.supported) {
    try {
      await encode('prefer-hardware')
      return
    } catch (error) {
      signal.throwIfAborted()
      if (
        !(error instanceof DOMException) ||
        ![
          'EncodingError',
          'NotSupportedError',
          'OperationError',
          'QuotaExceededError',
        ].includes(error.name)
      )
        throw error
    }
  }
  await encode('no-preference')

  async function encode(hardwareAcceleration: HardwareAcceleration) {
    signal.throwIfAborted()
    const canvas = new OffscreenCanvas(size.width, size.height)
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Could not initialize the video canvas')
    const video = new CanvasSource(canvas, {
      codec: 'avc',
      fullCodecString: codec,
      bitrate,
      hardwareAcceleration,
      latencyMode: 'quality',
      keyFrameInterval: Number.MAX_VALUE,
    })
    const audio = audioConfig ? new AudioSampleSource(audioConfig) : null
    const writable = await handle.createWritable()
    const stream = new WritableStream({
      write: (chunk: Parameters<typeof writable.write>[0]) =>
        writable.write(chunk),
    })
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: false }),
      target: new StreamTarget(stream, { chunked: true }),
    })
    output.addVideoTrack(video)
    if (audio) output.addAudioTrack(audio)
    let index = 0
    try {
      await output.start()
      await render(
        context,
        (timestampUs, durationUs) =>
          video.add(timestampUs / 1_000_000, durationUs / 1_000_000, {
            keyFrame: index++ % KEY_INTERVAL === 0,
          }),
        audio
      )
      signal.throwIfAborted()
      if (!index) throw new Error('Source range has no decodable video frames')
      await output.finalize()
      signal.throwIfAborted()
      await writable.close()
    } catch (error) {
      if (output.state === 'finalized') await writable.abort()
      else await output.cancel().finally(() => writable.abort())
      throw error
    }
  }
}
