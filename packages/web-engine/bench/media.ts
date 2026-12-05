import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSource,
  EncodedPacketSink,
  Input,
  Mp4OutputFormat,
  Output,
} from 'mediabunny'

export const durationUs = 12_000_000
export const fps = 30

export const loadReferenceProxy = async (width: number, height: number) => {
  const response = await fetch(`./fixtures/${width}x${height}-proxy.mp4`)
  if (
    !response.ok ||
    response.headers.get('content-type')?.includes('text/html')
  ) {
    throw new Error(
      'Run bench:fixtures --reference-proxies to generate the reference proxy'
    )
  }
  return response.blob()
}

export const loadFixture = async (width: number, height: number) => {
  const response = await fetch(`./fixtures/${width}x${height}.mp4`)
  if (
    response.ok &&
    !response.headers.get('content-type')?.includes('text/html')
  )
    return response.blob()
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Fixture canvas is unavailable')
  const target = new BufferTarget()
  const output = new Output({ target, format: new Mp4OutputFormat() })
  const video = new CanvasSource(canvas, {
    codec: 'avc',
    bitrate: 8_000_000,
    keyFrameInterval: 2,
  })
  output.addVideoTrack(video, { frameRate: fps })
  await output.start()
  for (let index = 0; index < (durationUs / 1_000_000) * fps; index++) {
    context.fillStyle = '#32415b'
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#efb366'
    context.fillRect((index * 21) % width, height / 4, width / 4, height / 2)
    // oxlint-disable-next-line eslint/no-await-in-loop -- Snapshot the canvas before moving to the next frame.
    await video.add(index / fps, 1 / fps)
  }
  await output.finalize()
  return new Blob([target.buffer!], { type: 'video/mp4' })
}

export const inspectProxy = async (blob: Blob) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(blob),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('Generated proxy has no video track')
    const sink = new EncodedPacketSink(track)
    let frames = 0
    let lastKey = -1
    let maxGop = 0
    let ordered = true
    let lastTime = -Infinity
    for await (const packet of sink.packets(undefined, undefined, {
      metadataOnly: true,
    })) {
      if (packet.type === 'key') {
        maxGop = Math.max(maxGop, frames - lastKey)
        lastKey = frames
      }
      ordered &&= packet.timestamp > lastTime
      lastTime = packet.timestamp
      frames++
    }
    const longSide = Math.max(track.displayWidth, track.displayHeight)
    if (
      track.codec !== 'avc' ||
      longSide > 1280 ||
      frames !== 360 ||
      maxGop !== 8 ||
      !ordered
    ) {
      throw new Error(
        `Invalid proxy: ${track.codec}, ${longSide}px, ${frames} frames, GOP ${maxGop}, ordered ${ordered}`
      )
    }
    return {
      longSide,
      frames,
      maxGop,
      ordered,
      codec: await track.getCodecParameterString(),
    }
  } finally {
    input.dispose()
  }
}
