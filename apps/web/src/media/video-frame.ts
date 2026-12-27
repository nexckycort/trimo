import { registerHevc } from '@trimo/web-engine'

export const videoFrame = async (source: Blob, atUs: number, width: number) => {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } =
    await import('mediabunny')
  await registerHevc()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(source),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return null
    const sink = new CanvasSink(track, { width, poolSize: 1 })
    const first = await track.getFirstTimestamp()
    return (await sink.getCanvas(Math.max(first, atUs / 1_000_000)))?.canvas
  } finally {
    input.dispose()
  }
}
