import type { EngineTimeline } from '@trimo/core'
import type { Renderer } from '../../renderer.ts'
import { planCuts } from '../../scheduling.ts'
import { createComposeFrame, type Layer, overlaySlot } from '../layers.ts'
import { createScenePlan, planOverlays, planScene } from '../scene.ts'
import { PATTERNS } from './scenes.ts'

type Scene = Pick<EngineTimeline, 'segments' | 'overlays'>

export const composeFrameAt = (
  timeline: Scene,
  timeUs: number,
  layers: Record<string, Layer>,
  mattes: Record<string, VideoFrame> = {}
) => {
  const plan = planScene(
    createScenePlan(),
    planCuts(timeline.segments),
    timeline.segments.map((segment) => segment.transition),
    planOverlays(timeline.overlays),
    timeUs
  )
  const frame = createComposeFrame()
  frame.timeUs = timeUs
  frame.mainCount = plan.mainCount
  frame.transition = plan.transition
  frame.progress = plan.progress
  frame.overlayCount = plan.overlayCount
  plan.main.slice(0, plan.mainCount).forEach((index, slot) => {
    const segment = timeline.segments[index]!
    frame.main[slot] = { segment, picture: layers[segment.uri] }
  })
  plan.overlays.slice(0, plan.overlayCount).forEach((index, slot) => {
    const overlay = timeline.overlays[index]!
    const layer = overlaySlot(frame, slot)
    layer.overlay = overlay
    layer.picture = layers[overlay.uri]
    layer.matte = overlay.cutout ? mattes[overlay.cutout.uri] : undefined
  })
  return frame
}

export const uploadPatterns = async (renderer: Renderer, timeline: Scene) =>
  Object.fromEntries(
    await Promise.all(
      [
        ...new Set(
          [...timeline.segments, ...timeline.overlays].map((item) => item.uri)
        ),
      ].map(async (uri) => {
        const image = await bitmap(uri)
        try {
          return [uri, renderer.upload(image)] as const
        } finally {
          image.close()
        }
      })
    )
  )

export const patternMattes = async (timeline: Scene) =>
  Object.fromEntries(
    await Promise.all(
      [
        ...new Set(
          timeline.overlays.flatMap((overlay) => overlay.cutout?.uri ?? [])
        ),
      ].map(async (uri) => {
        const image = await bitmap(uri)
        try {
          return [uri, new VideoFrame(image, { timestamp: 0 })] as const
        } finally {
          image.close()
        }
      })
    )
  )

const bitmap = (key: string) => {
  const pattern = PATTERNS[key]!
  const data = new ImageData(pattern.width, pattern.height)
  for (let y = 0; y < pattern.height; y++)
    for (let x = 0; x < pattern.width; x++) {
      const color = pattern.color(
        (x + 0.5) / pattern.width,
        (y + 0.5) / pattern.height
      )
      data.data.set(
        color.map((channel) => Math.round(channel * 255)),
        (y * pattern.width + x) * 4
      )
    }
  return createImageBitmap(data, { premultiplyAlpha: 'none' })
}
