import { media } from '@trimo/theme'
import { registerHevc } from '@trimo/web-engine'
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny'
import { sheetLayout } from './contact-sheet-model'

export type ContactSheetRequest = {
  file: File
  kind: 'video' | 'image'
  width: number
  height: number
  timesUs: number[]
  maxSize: number
  mime: 'image/png' | 'image/jpeg'
}
export type ContactSheetResult = Awaited<ReturnType<typeof makeSheet>>

const makeSheet = async (request: ContactSheetRequest) => {
  const layout = sheetLayout(
    request.timesUs.length,
    request.width,
    request.height,
    request.maxSize
  )
  const sheet = new OffscreenCanvas(layout.width, layout.height)
  const context = sheet.getContext('2d')
  if (!context) throw new Error('A contact sheet canvas is unavailable')
  context.fillStyle = media.frame
  context.fillRect(0, 0, sheet.width, sheet.height)
  context.fillStyle = media.foreground
  context.font = `${Math.max(5, Math.floor(layout.label * 0.7))}px monospace`
  context.textBaseline = 'middle'
  const draw = (
    frame: CanvasImageSource | null,
    index: number,
    frameTimeUs: number | null
  ) => {
    const x = (index % layout.columns) * layout.tileWidth
    const y =
      Math.floor(index / layout.columns) * (layout.tileHeight + layout.label)
    if (frame)
      context.drawImage(frame, x, y, layout.tileWidth, layout.tileHeight)
    const seconds = (
      (frameTimeUs ?? request.timesUs[index] ?? 0) / 1_000_000
    ).toFixed(3)
    context.fillText(
      `${seconds}s`,
      x + 2,
      y + layout.tileHeight + layout.label / 2,
      Math.max(1, layout.tileWidth - 4)
    )
    return {
      requestedUs: request.timesUs[index] ?? 0,
      timeUs: frameTimeUs,
      x,
      y,
      width: layout.tileWidth,
      height: layout.tileHeight,
    }
  }
  if (request.kind === 'image') {
    const bitmap = await createImageBitmap(request.file, {
      resizeWidth: layout.tileWidth,
      resizeHeight: layout.tileHeight,
    })
    const frames = [draw(bitmap, 0, 0)]
    bitmap.close()
    return {
      blob: await sheet.convertToBlob({ type: request.mime, quality: 0.85 }),
      width: sheet.width,
      height: sheet.height,
      frames,
    }
  }
  await registerHevc()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(request.file),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode()))
      throw new Error('The source video cannot be decoded')
    const first = await track.getFirstTimestamp()
    const sink = new CanvasSink(track, {
      width: layout.tileWidth,
      height: layout.tileHeight,
      fit: 'contain',
      poolSize: 1,
    })
    const timestamps = request.timesUs.map((timeUs) =>
      Math.max(first, timeUs / 1_000_000)
    )
    const frames: ReturnType<typeof draw>[] = []
    for await (const frame of sink.canvasesAtTimestamps(timestamps)) {
      frames.push(
        draw(
          frame?.canvas ?? null,
          frames.length,
          frame ? Math.round(frame.timestamp * 1_000_000) : null
        )
      )
    }
    if (frames.every((frame) => frame.timeUs === null))
      throw new Error('No video frames were available at the requested times')
    return {
      blob: await sheet.convertToBlob({ type: request.mime, quality: 0.85 }),
      width: sheet.width,
      height: sheet.height,
      frames,
    }
  } finally {
    input.dispose()
  }
}

self.addEventListener('message', (event: MessageEvent<ContactSheetRequest>) => {
  void makeSheet(event.data).then(
    (result) => postMessage({ result }),
    (error: unknown) =>
      postMessage({
        error: error instanceof Error ? error.message : String(error),
      })
  )
})
