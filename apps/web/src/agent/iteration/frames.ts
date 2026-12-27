import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { croppingClipId } from '@/editor/framing/crop-store'
import { pausePlayback } from '@/editor/playback'
import { previewCanvas } from '@/editor/preview-surface'
import { stabilizationStore } from '@/editor/stabilize/stabilize-store'
import { isExporting } from '@/export/export-status'
import { mediaSettled, mediaStore } from '@/media/media-store'
import { mediaLoading } from '@/media/preview-sources'
import { currentPalette } from '@/theme/current-palette'
import { base64, captureFrame } from '../commands/frame'
import { settlesWithin } from '../commands/model'
import type { AgentCommandContext } from '../dispatch'
import { pixelChange } from '../pixel-change'
import { frameDependencies } from './diagnostics'
import {
  createBoundedCache,
  pixelStats,
  sampleTimes,
  type TimeRange,
} from './math'

const FrameImage = Schema.Struct({
  mime: Schema.String,
  data: Schema.String,
  width: Schema.Number,
  height: Schema.Number,
  timeUs: Schema.Number,
})

export type ImageResult = typeof FrameImage.Type
type SampleOptions = TimeRange & {
  frames?: number
  maxSize?: number
  threshold?: number
}
const cache = createBoundedCache<ImageResult>(16 * 1024 * 1024)
let sourceState: unknown,
  stabilizationState: unknown,
  canvasState: unknown,
  canvasSize = '',
  projectId = ''
let busy = false
export const assertInspectionIdle = () => {
  if (busy) throw new AgentError('busy', 'Frame inspection is running')
}

export async function sampleFrames(
  options: SampleOptions,
  context: AgentCommandContext,
  includeSheet = true
) {
  const project = editorStore.state.history.present
  if (
    !(await settlesWithin(
      mediaSettled(Object.keys(project.assets)),
      120_000,
      context.signal
    ))
  )
    throw new AgentError('busy', 'Wait for media to load')
  if (editorStore.state.history.present !== project)
    throw new AgentError(
      'stale_state',
      'The project changed while loading media'
    )
  assertInspectionIdle()
  if (isExporting()) throw new AgentError('busy', 'An export is running')
  if (editorStore.state.draft || croppingClipId())
    throw new AgentError(
      'busy',
      'Finish the active edit or crop before inspecting'
    )
  const media = mediaStore.state
  const stabilization = stabilizationStore.state.uris
  const canvas = previewCanvas.current
  if (!canvas || document.visibilityState !== 'visible')
    throw new AgentError('preview_unavailable', 'Open the visible editor first')
  if (mediaLoading(project.assets, media))
    throw new AgentError('busy', 'Wait for media to load')
  if (Object.keys(project.assets).some((id) => media.missing[id]))
    throw new AgentError('not_found', 'Project has missing media')
  const sizeKey = `${canvas.width}x${canvas.height}`
  if (
    sourceState !== media ||
    stabilizationState !== stabilization ||
    canvasState !== canvas ||
    canvasSize !== sizeKey ||
    projectId !== project.id
  ) {
    cache.clear()
    sourceState = media
    stabilizationState = stabilization
    canvasState = canvas
    canvasSize = sizeKey
    projectId = project.id
  }
  const times = sampleTimes(options, options.frames ?? 8)
  const maxSize = options.maxSize ?? 320
  const samples: {
    requestedUs: number
    timeUs: number
    cached: boolean
    darkFraction: number
    meanLuminance: number
    palette: ReturnType<typeof pixelStats>['palette']
    motionDifference: number | null
  }[] = []
  let sheet: OffscreenCanvas | undefined,
    painter: OffscreenCanvasRenderingContext2D | null = null
  let previous: Uint8ClampedArray | undefined
  const columns = Math.min(4, times.length)
  const check = () => {
    context.signal.throwIfAborted()
    if (
      editorStore.state.history.present !== project ||
      editorStore.state.draft ||
      croppingClipId() ||
      mediaStore.state !== media ||
      stabilizationStore.state.uris !== stabilization ||
      previewCanvas.current !== canvas ||
      `${canvas.width}x${canvas.height}` !== sizeKey
    )
      throw new AgentError(
        'stale_state',
        'The editor or media changed during inspection; retry'
      )
  }
  busy = true
  try {
    pausePlayback()
    for (const [index, timeUs] of times.entries()) {
      check()
      const key = `${timeUs}:${maxSize}:${frameDependencies(project, timeUs, stabilization)}`
      let frame = cache.get(key)
      const cached = Boolean(frame)
      if (!frame) {
        frame = Schema.decodeUnknownSync(FrameImage)(
          // oxlint-disable-next-line eslint/no-await-in-loop -- the preview renders one frame at a time.
          await captureFrame(
            { timeUs, maxSize, format: 'png', exact: true },
            context
          )
        )
        check()
        if (frame.timeUs !== timeUs)
          throw new AgentError(
            'stale_state',
            `Expected ${timeUs} us; preview returned ${frame.timeUs} us`
          )
        cache.set(key, frame, frame.data.length * 2 + key.length * 2)
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- each frame is drawn before the next capture reuses the preview.
      const bitmap = await createImageBitmap(
        new Blob(
          [Uint8Array.from(atob(frame.data), (ch) => ch.charCodeAt(0))],
          { type: frame.mime }
        )
      )
      try {
        if (includeSheet && !sheet) {
          sheet = new OffscreenCanvas(
            columns * frame.width,
            Math.ceil(times.length / columns) * (frame.height + 20)
          )
          painter = sheet.getContext('2d')
          if (!painter) throw new Error('Contact sheet canvas unavailable')
          painter.fillStyle = currentPalette().card
          painter.fillRect(0, 0, sheet.width, sheet.height)
          painter.font = '12px sans-serif'
        }
        if (painter) {
          const x = (index % columns) * frame.width,
            y = Math.floor(index / columns) * (frame.height + 20)
          painter.drawImage(bitmap, x, y)
          painter.fillStyle = currentPalette().foreground
          painter.fillText(
            `${(frame.timeUs / 1e6).toFixed(3)} s`,
            x + 5,
            y + frame.height + 14
          )
        }
        const tiny = new OffscreenCanvas(64, 64),
          ctx = tiny.getContext('2d')!
        ctx.drawImage(bitmap, 0, 0, 64, 64)
        const rgba = ctx.getImageData(0, 0, 64, 64).data
        const stats = pixelStats(rgba, options.threshold)
        samples.push({
          requestedUs: timeUs,
          timeUs: frame.timeUs,
          cached,
          ...stats,
          motionDifference: previous ? pixelChange(previous, rgba) : null,
        })
        previous = rgba
      } finally {
        bitmap.close()
      }
      context.progress((index + 1) / times.length, 'Inspecting frames')
    }
    check()
    let image: ImageResult | undefined
    if (sheet) {
      const blob = await sheet.convertToBlob({
        type: 'image/jpeg',
        quality: 0.86,
      })
      image = {
        mime: 'image/jpeg',
        data: await base64(blob),
        width: sheet.width,
        height: sheet.height,
        timeUs: options.startUs,
      }
    }
    check()
    return {
      samples,
      ...(image && { images: [image] }),
      cacheBytes: cache.bytes,
      sampled: true,
      playbackPaused: true,
    }
  } finally {
    busy = false
  }
}
