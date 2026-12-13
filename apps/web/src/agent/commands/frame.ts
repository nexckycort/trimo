import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import { playheadUs, renderedFrame, seekPlayback } from '@/editor/playback'
import { previewCanvas } from '@/editor/preview-surface'
import type { AgentCommandHandler } from '../dispatch'
import { scaledFrameSize } from './frame-model'

const FrameParams = Schema.Struct({
  timeUs: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  maxSize: Schema.Int.check(Schema.isBetween({ minimum: 64, maximum: 1920 })),
  format: Schema.Literals(['jpeg', 'png']),
})

export const captureFrame: AgentCommandHandler = async (params) => {
  const decoded = Schema.decodeUnknownResult(FrameParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid frame capture request',
      String(decoded.failure)
    )
  if (document.visibilityState !== 'visible')
    throw new AgentError('tab_hidden', 'The editor tab is not visible')
  const canvas = previewCanvas.current
  if (!canvas)
    throw new AgentError('preview_unavailable', 'The preview is unavailable')
  const userUs = playheadUs()
  return captureCanvas(canvas, decoded.success).finally(() => {
    if (decoded.success.timeUs !== undefined) seekPlayback(userUs)
  })
}

const captureCanvas = async (
  canvas: HTMLCanvasElement,
  request: typeof FrameParams.Type
) => {
  const timeUs = await renderedFrame(request.timeUs ?? null, 5_000)
  if (timeUs === null)
    throw new AgentError(
      'preview_unavailable',
      'No WebGPU preview engine is attached to this tab'
    )
  await nextPaint()
  await nextPaint()
  const size = scaledFrameSize(canvas.width, canvas.height, request.maxSize)
  const bitmap = await createImageBitmap(canvas, {
    resizeWidth: size.width,
    resizeHeight: size.height,
  }).catch(() => {
    throw new AgentError(
      'preview_unavailable',
      'The preview frame could not be read'
    )
  })
  const output = new OffscreenCanvas(size.width, size.height)
  const context = output.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new AgentError('preview_unavailable', 'A frame canvas is unavailable')
  }
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const mime = request.format === 'png' ? 'image/png' : 'image/jpeg'
  const blob = await output.convertToBlob({ type: mime, quality: 0.85 })
  return {
    mime,
    data: await base64(blob),
    width: size.width,
    height: size.height,
    timeUs,
  }
}

const nextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const base64 = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunks = Array.from(
    { length: Math.ceil(bytes.length / 32_768) },
    (_, index) =>
      String.fromCharCode(
        ...bytes.subarray(index * 32_768, (index + 1) * 32_768)
      )
  )
  return btoa(chunks.join(''))
}
