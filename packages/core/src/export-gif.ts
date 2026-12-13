import type { Canvas } from './project.ts'

export type GifSettings = { width: number; fps: number }

export const GIF_WIDTHS: readonly number[] = [320, 480, 640]
export const GIF_FRAME_RATES: readonly number[] = [10, 15, 20]
export const DEFAULT_GIF: GifSettings = { width: 480, fps: 15 }

const US_PER_SECOND = 1_000_000
const MAX_PIXEL_FRAMES = 64_000_000
const BYTES_PER_PIXEL_FRAME = 0.2

export const gifSize = (canvas: Canvas, width: number) => ({
  width: even(width),
  height: even((width * canvas.height) / canvas.width),
})

export const gifFrameCount = (durationUs: number, fps: number) =>
  Math.max(1, Math.ceil((durationUs * fps) / US_PER_SECOND - 0.5))

export const gifMaxDurationUs = (canvas: Canvas, gif: GifSettings) => {
  const size = gifSize(canvas, gif.width)
  const frames = Math.floor(MAX_PIXEL_FRAMES / (size.width * size.height))
  return Math.floor((frames * US_PER_SECOND) / gif.fps)
}

export const estimateGifBytes = (
  canvas: Canvas,
  gif: GifSettings,
  durationUs: number
) => {
  const size = gifSize(canvas, gif.width)
  return Math.round(
    size.width *
      size.height *
      gifFrameCount(durationUs, gif.fps) *
      BYTES_PER_PIXEL_FRAME
  )
}

export const gifCentiseconds = (frame: number, fps: number) =>
  Math.max(
    1,
    Math.round(((frame + 1) * 100) / fps) - Math.round((frame * 100) / fps)
  )

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2)
