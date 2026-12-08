import {
  ALL_FORMATS,
  BlobSource,
  EncodedPacketSink,
  Input,
  type InputVideoTrack,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  VideoSample,
  VideoSampleSource,
} from 'mediabunny'
import { epochMs, type PreviewActivity, previewBusy } from './activity.ts'
import { proxySurface } from './proxy-surface.ts'

declare const self: DedicatedWorkerGlobalScope

const PROXY_CODEC = 'avc1.42e02a'
const PROXY_BITRATE = 3_000_000
const IN_FLIGHT = 3
const DECODE_QUEUE = 8

const createProxy = async (assetId: string, blob: Blob) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(blob),
  })
  const root = await navigator.storage.getDirectory()
  const proxies = await root.getDirectoryHandle('proxies', { create: true })
  const name = `${assetId}.mp4`
  const handle = await proxies.getFileHandle(name, { create: true })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('Proxy source has no video track')
    const scale = Math.min(
      1,
      1280 / Math.max(track.displayWidth, track.displayHeight)
    )
    const width = Math.max(2, Math.floor((track.displayWidth * scale) / 2) * 2)
    const height = Math.max(
      2,
      Math.floor((track.displayHeight * scale) / 2) * 2
    )
    const hardware = await VideoEncoder.isConfigSupported({
      codec: PROXY_CODEC,
      width,
      height,
      bitrate: PROXY_BITRATE,
      hardwareAcceleration: 'prefer-hardware',
    })
    await (hardware.supported
      ? transcode(track, handle, width, height, 'prefer-hardware').catch(
          (error: unknown) => {
            if (!(error instanceof DOMException)) throw error
            return transcode(track, handle, width, height, 'no-preference')
          }
        )
      : transcode(track, handle, width, height, 'no-preference'))
    return await handle.getFile()
  } catch (error) {
    if ((await handle.getFile()).size === 0) await proxies.removeEntry(name)
    throw error
  } finally {
    input.dispose()
  }
}

const transcode = async (
  track: InputVideoTrack,
  handle: FileSystemFileHandle,
  width: number,
  height: number,
  hardwareAcceleration: HardwareAcceleration
) => {
  const writable = await handle.createWritable()
  const surface = await proxySurface(width, height, track.rotation).catch(
    async (error: unknown) => {
      await writable.abort()
      throw error
    }
  )
  const video = new VideoSampleSource({
    codec: 'avc',
    fullCodecString: PROXY_CODEC,
    bitrate: PROXY_BITRATE,
    hardwareAcceleration,
    keyFrameInterval: Number.MAX_VALUE,
  })
  const stream = new WritableStream({
    write: (chunk: Parameters<typeof writable.write>[0]) =>
      writable.write(chunk),
  })
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: false }),
    target: new StreamTarget(stream, { chunked: true }),
  })
  output.addVideoTrack(video)
  const inFlight: Promise<VideoSample>[] = []
  let index = 0
  const encodeNext = async () => {
    const scaled = await inFlight.shift()!
    try {
      await video.add(scaled, { keyFrame: index % 8 === 0 })
    } finally {
      scaled.close()
    }
    index++
  }
  try {
    await output.start()
    for await (const sample of decodeFrames(track)) {
      inFlight.push(surface.scale(sample))
      // oxlint-disable-next-line eslint/no-await-in-loop -- frames reach the encoder in order, and fewer are in flight while the preview plays or scrubs.
      while (inFlight.length >= inFlightLimit()) await encodeNext()
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- frames reach the encoder in order.
    while (inFlight.length > 0) await encodeNext()
    if (!index) throw new Error('Proxy source has no decodable frames')
    await output.finalize()
    await writable.close()
  } catch (error) {
    await Promise.all(
      inFlight.splice(0).map((scaled) =>
        scaled.then(
          (sample) => sample.close(),
          () => undefined
        )
      )
    )
    await output.cancel().finally(() => writable.abort())
    throw error
  } finally {
    surface.close()
  }
}

async function* decodeFrames(track: InputVideoTrack) {
  const config = await track.getDecoderConfig()
  if (!config) throw new Error('Proxy source has no decodable video')
  const packets = new EncodedPacketSink(track)
  const frames: VideoFrame[] = []
  const state: { failure: unknown; wake: () => void; flushed: boolean } = {
    failure: undefined,
    wake: () => {},
    flushed: false,
  }
  const decoder = new VideoDecoder({
    output: (frame) => {
      frames.push(frame)
      state.wake()
    },
    error: (error) => {
      state.failure = error
      state.wake()
    },
  })
  decoder.addEventListener('dequeue', () => state.wake())
  decoder.configure(config)
  try {
    let packet = await packets.getFirstPacket()
    while (packet || frames.length > 0 || !state.flushed) {
      if (state.failure) throw state.failure
      const frame = frames.shift()
      if (frame) {
        yield new VideoSample(frame, { rotation: track.rotation })
        continue
      }
      if (packet && decoder.decodeQueueSize < decodeQueueLimit()) {
        decoder.decode(packet.toEncodedVideoChunk())
        // oxlint-disable-next-line eslint/no-await-in-loop -- the current demux packet identifies the next one.
        packet = await packets.getNextPacket(packet)
        continue
      }
      if (!packet) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the last frames only leave the decoder on flush.
        await decoder.flush()
        state.flushed = true
        continue
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- one decoder, fed and drained in order.
      await new Promise<void>((resolve) => {
        state.wake = resolve
      })
    }
  } finally {
    frames.splice(0).forEach((frame) => frame.close())
    if (decoder.state !== 'closed') decoder.close()
  }
}

const state: { previews: PreviewActivity[] } = { previews: [] }

const inFlightLimit = () =>
  previewBusy(state.previews, epochMs()) ? 1 : IN_FLIGHT

const decodeQueueLimit = () =>
  previewBusy(state.previews, epochMs()) ? 1 : DECODE_QUEUE

self.addEventListener(
  'message',
  (
    event: MessageEvent<{
      assetId?: string
      source?: Blob
      previews: PreviewActivity[]
    }>
  ) => {
    state.previews = event.data.previews
    if (event.data.assetId === undefined || !event.data.source) return
    void createProxy(event.data.assetId, event.data.source).then(
      (file) => self.postMessage(file, []),
      (error: unknown) =>
        self.postMessage(
          error instanceof Error ? error.message : String(error),
          []
        )
    )
  }
)
