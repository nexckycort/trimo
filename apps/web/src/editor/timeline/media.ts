import type { Palette } from '@trimo/theme'

export const THUMBNAIL_WIDTH = 160

export type Waveform = { peaksPerSecond: number; peaks: Float32Array }

export type TimelineMedia = {
  thumbnail: (assetId: string, sourceUs: number) => Promise<ImageBitmap>
  waveform: (assetId: string) => Promise<Waveform>
}

const STUB_HEIGHT = 90
const STUB_PEAKS_PER_SECOND = 50

export const createStubMedia = (palette: () => Palette): TimelineMedia => {
  const canvas = new OffscreenCanvas(THUMBNAIL_WIDTH, STUB_HEIGHT)
  const context = canvas.getContext('2d')
  return {
    thumbnail: async (assetId, sourceUs) => {
      const colors = palette()
      const tints = [
        colors.primary,
        colors.audioLane,
        colors.textLane,
        colors.overlayLane,
        colors.filterLane,
      ]
      if (context) {
        context.fillStyle = colors.clip
        context.fillRect(0, 0, THUMBNAIL_WIDTH, STUB_HEIGHT)
        context.fillStyle = tints[hash(assetId) % tints.length]!
        context.globalAlpha = 0.35 + ((sourceUs / 1_000_000) % 5) / 10
        context.fillRect(
          0,
          STUB_HEIGHT * 0.55,
          THUMBNAIL_WIDTH,
          STUB_HEIGHT * 0.45
        )
        context.globalAlpha = 1
        context.fillStyle = colors.foreground
        context.font = '600 22px system-ui, sans-serif'
        context.fillText(`${(sourceUs / 1_000_000).toFixed(1)}s`, 10, 32)
      }
      return canvas.transferToImageBitmap()
    },
    waveform: async (assetId) => {
      const seed = hash(assetId)
      const peaks = new Float32Array(STUB_PEAKS_PER_SECOND * 600)
      peaks.forEach((_, index) => {
        peaks[index] =
          0.15 +
          0.55 *
            Math.abs(Math.sin((index + seed) * 0.071)) *
            Math.abs(Math.sin((index + seed) * 0.013))
      })
      return { peaksPerSecond: STUB_PEAKS_PER_SECOND, peaks }
    },
  }
}

const hash = (text: string) =>
  Array.from({ length: text.length }, (_, index) =>
    text.charCodeAt(index)
  ).reduce((value, code) => (value * 31 + code) >>> 0, 7)
