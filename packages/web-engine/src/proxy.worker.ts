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
import {
  epochMs,
  type PreviewActivity,
  previewBusy,
  previewNeedsDecoder,
  proxyDecodeDelayMs,
} from './activity.ts'
import { proxySurface } from './proxy-surface.ts'
import { TrackDecoder } from './track-decoder.ts'

declare const self: DedicatedWorkerGlobalScope

const PROXY_CODEC = 'avc1.42e02a'
const PROXY_BITRATE = 3_000_000
const IN_FLIGHT = 3
const DECODE_QUEUE = 8
const PREVIEW_RETRY_MS = 25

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
  const durationSeconds = await track.computeDuration()
  const inFlight: Promise<VideoSample>[] = []
  let percent = 0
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
      const reached = Math.floor((100 * sample.timestamp) / durationSeconds)
      if (reached > percent && reached < 100) {
        percent = reached
        self.postMessage(percent / 100, [])
      }
      inFlight.push(surface.scale(sample).finally(() => sample.close()))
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
  const status: { failure: unknown; flushed: boolean } = {
    failure: undefined,
    flushed: false,
  }
  if (!track.codec) throw new Error('Proxy source has no codec')
  const decoder = new TrackDecoder(track.codec, {
    onFrame: (frame) => {
      frames.push(frame)
    },
    onError: (error) => {
      status.failure = error
    },
    onWake: () => {},
  })
  await decoder.configure(config)
  try {
    let packet = await packets.getFirstPacket()
    let lastDecodeAtMs = Number.NEGATIVE_INFINITY
    while (packet || frames.length > 0 || !status.flushed) {
      if (status.failure) throw status.failure
      const frame = frames.shift()
      if (frame) {
        yield new VideoSample(frame, { rotation: track.rotation })
        continue
      }
      if (!packet) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the last frames only leave the decoder on flush.
        await decoder.flush()
        status.flushed = true
        continue
      }
      const nowMs = epochMs()
      const delay = previewNeedsDecoder(state.previews, nowMs)
        ? proxyDecodeDelayMs(lastDecodeAtMs, nowMs)
        : 0
      const queueLimit = previewBusy(state.previews, nowMs) ? 1 : DECODE_QUEUE
      if (delay > 0 || decoder.decodeQueueSize >= queueLimit) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the queue is the decoder's backpressure.
        await (delay > 0
          ? new Promise((resolve) =>
              setTimeout(resolve, Math.min(delay, PREVIEW_RETRY_MS))
            )
          : decoder.waitForQueue(queueLimit))
        continue
      }
      lastDecodeAtMs = nowMs
      decoder.decode(packet)
      // oxlint-disable-next-line eslint/no-await-in-loop -- the current demux packet identifies the next one.
      packet = await packets.getNextPacket(packet)
    }
  } finally {
    frames.splice(0).forEach((frame) => frame.close())
    decoder.close()
  }
}

const state: { previews: PreviewActivity[] } = { previews: [] }

const inFlightLimit = () =>
  previewBusy(state.previews, epochMs()) ? 1 : IN_FLIGHT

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
