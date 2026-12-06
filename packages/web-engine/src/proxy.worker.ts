import {
  ALL_FORMATS,
  BlobSource,
  Input,
  type InputVideoTrack,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  VideoSampleSink,
  VideoSampleSource,
} from 'mediabunny'
import { proxySurface } from './proxy-surface.ts'

declare const self: DedicatedWorkerGlobalScope

const PROXY_CODEC = 'avc1.42e02a'
const PROXY_BITRATE = 3_000_000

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
  try {
    await output.start()
    let index = 0
    const sink = new VideoSampleSink(track)
    for await (const sample of sink.samples(0)) {
      try {
        const scaled = await surface.scale(sample)
        try {
          await video.add(scaled, { keyFrame: index % 8 === 0 })
        } finally {
          scaled.close()
        }
        index++
      } finally {
        sample.close()
      }
    }
    if (!index) throw new Error('Proxy source has no decodable frames')
    await output.finalize()
    await writable.close()
  } catch (error) {
    await output.cancel().finally(() => writable.abort())
    throw error
  } finally {
    surface.close()
  }
}

self.addEventListener(
  'message',
  (event: MessageEvent<{ assetId: string; source: Blob }>) => {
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
