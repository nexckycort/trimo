import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny'

export type FrameRequest = { file: Blob; atSeconds: number; width: number }
export type FrameResult = { blob: Blob; width: number; height: number }

const capture = async (request: FrameRequest) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(request.file),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return null
    const sink = new CanvasSink(track, { width: request.width, poolSize: 1 })
    const first = await track.getFirstTimestamp()
    const frame = await sink.getCanvas(Math.max(first, request.atSeconds))
    if (!(frame?.canvas instanceof OffscreenCanvas)) return null
    return {
      width: frame.canvas.width,
      height: frame.canvas.height,
      blob: await frame.canvas.convertToBlob({
        type: 'image/jpeg',
        quality: 0.92,
      }),
    }
  } finally {
    input.dispose()
  }
}

self.addEventListener('message', (event: MessageEvent<FrameRequest>) => {
  void capture(event.data).then(
    (frame) => postMessage(frame, { transfer: [] }),
    () => postMessage(null, { transfer: [] })
  )
})
