import {
  type ExportRequest,
  gifCentiseconds,
  gifFrameCount,
  type LoudnessMeasurement,
  loudnessGainDb,
} from '@trimo/core'
import type { ExportVideoOptions } from 'trimo-engine'

export const toNativeOptions = (
  request: ExportRequest,
  gainDb: number
): ExportVideoOptions => ({
  width: request.options.width,
  height: request.options.height,
  fps: request.options.fps,
  videoBitrate: request.options.videoBitrate,
  audioBitrate: request.options.audioBitrate,
  videoCodec: request.options.videoCodec,
  audioOnly: request.options.audioOnly,
  ...(request.options.audioContainer && {
    audioContainer: request.options.audioContainer,
  }),
  ...(gainDb !== 0 && { gainDb }),
  ...(request.options.gif && {
    gif: true,
    gifDelays: gifDelays(request.timeline.durationUs, request.options.fps),
  }),
})

export const gifDelays = (durationUs: number, fps: number) =>
  Array.from({ length: gifFrameCount(durationUs, fps) }, (_, frame) =>
    gifCentiseconds(frame, fps)
  )

export const gainFor = (
  request: ExportRequest,
  measured: LoudnessMeasurement
) =>
  request.options.loudness
    ? loudnessGainDb(measured, request.options.loudness)
    : 0
