import {
  ALL_FORMATS,
  BlobSource,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  VideoSampleSink,
} from 'mediabunny'

declare const self: DedicatedWorkerGlobalScope

const transcode = async (assetId: string, blob: Blob) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(blob),
  })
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
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Could not initialize the proxy canvas')
    const video = new CanvasSource(canvas, {
      codec: 'avc',
      fullCodecString: 'avc1.42e02a',
      bitrate: 3_000_000,
      hardwareAcceleration: 'prefer-hardware',
      keyFrameInterval: Number.MAX_VALUE,
    })
    const root = await navigator.storage.getDirectory()
    const proxies = await root.getDirectoryHandle('proxies', { create: true })
    const handle = await proxies.getFileHandle(`${assetId}.mp4`, {
      create: true,
    })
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
    try {
      await output.start()
      let index = 0
      const sink = new VideoSampleSink(track)
      for await (const sample of sink.samples(0)) {
        try {
          sample.draw(context, 0, 0, width, height)
          await video.add(Math.max(0, sample.timestamp), sample.duration, {
            keyFrame: index % 8 === 0,
          })
          index++
        } finally {
          sample.close()
        }
      }
      if (!index) throw new Error('Proxy source has no decodable frames')
      await output.finalize()
      await writable.close()
      return handle.getFile()
    } catch (error) {
      await output.cancel().finally(() => writable.abort())
      throw error
    }
  } finally {
    input.dispose()
  }
}

self.addEventListener(
  'message',
  (event: MessageEvent<{ assetId: string; source: Blob }>) => {
    void transcode(event.data.assetId, event.data.source).then(
      (file) => self.postMessage(file, []),
      (error: unknown) =>
        self.postMessage(
          error instanceof Error ? error.message : String(error),
          []
        )
    )
  }
)
