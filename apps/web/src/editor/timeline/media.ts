import type { Palette } from '@trimo/theme'
import {
  type MediaReply,
  type MediaRequest,
  THUMBNAIL_WIDTH,
} from '@trimo/web-engine'

export type TimelineMedia = {
  connect: () => { port: MessagePort; close: () => void }
}

const STUB_HEIGHT = 90
const STUB_PEAKS_PER_SECOND = 50

export const createStubMedia = (palette: () => Palette): TimelineMedia => {
  const canvas = new OffscreenCanvas(THUMBNAIL_WIDTH, STUB_HEIGHT)
  const context = canvas.getContext('2d')
  const thumbnail = (assetId: string, sourceUs: number) => {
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
  }
  return {
    connect: () => {
      const channel = new MessageChannel()
      const port = channel.port2
      const reply = (message: MediaReply, transfer: Transferable[]) =>
        port.postMessage(message, transfer)
      port.addEventListener('message', (event: MessageEvent<MediaRequest>) => {
        const request = event.data
        if (request.type === 'thumbnails')
          request.requests.forEach((wanted) => {
            const bitmap = thumbnail(wanted.assetId, wanted.sourceUs)
            reply({ type: 'thumbnail', ...wanted, bitmap }, [bitmap])
          })
        if (request.type === 'waveforms')
          request.assetIds.forEach((assetId) =>
            reply(
              { type: 'waveform', assetId, waveform: waveform(assetId) },
              []
            )
          )
      })
      port.start()
      return { port: channel.port1, close: () => port.close() }
    },
  }
}

const waveform = (assetId: string) => {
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
}

const hash = (text: string) =>
  Array.from({ length: text.length }, (_, index) =>
    text.charCodeAt(index)
  ).reduce((value, code) => (value * 31 + code) >>> 0, 7)
