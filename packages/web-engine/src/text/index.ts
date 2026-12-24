import type { EngineText } from '@trimo/core'
import { createFontResolver } from './families.ts'
import type { FontStore } from './fonts.ts'
import { layoutText, type Reveal } from './layout.ts'
import {
  createTextPass,
  type FrameRect,
  type TextQuad,
  type TextTexture,
} from './pass.ts'
import {
  createPlacement,
  isMoving,
  place,
  revealed,
  type Timing,
  timingOf,
} from './placement.ts'
import { canvasMeasure, createTextCanvas, rasterize } from './raster.ts'

export type { FrameRect, TextQuad, TextTexture } from './pass.ts'

const LOOKAHEAD_US = 1_500_000
const BUDGET_BYTES = 64 * 1024 * 1024
const NONE: readonly string[] = []

type Slot = { text: EngineText; timing: Timing; key: string }
type Raster = { texture: TextTexture; reveal: Reveal | null; usedAt: number }

export type TextLayers = ReturnType<typeof createTextLayers>

export const createTextLayers = (
  device: GPUDevice,
  format: GPUTextureFormat,
  fonts: FontStore
) => {
  const pass = createTextPass(device, format)
  const context = createTextCanvas()
  const measure = canvasMeasure(createTextCanvas())
  const resolver = createFontResolver(fonts.loaded, fonts.isPending)
  const rasters = new Map<string, Raster>()
  const placement = createPlacement()
  const quads: TextQuad[] = []
  const shown: Slot[] = []
  const moving: boolean[] = []
  let slots: Slot[] = []
  let count = 0
  let frameWidth = 0
  let frameHeight = 0
  let tick = 0
  let reported = 0
  let bytes = 0
  let outdated = false

  const keyOf = (text: EngineText, timing: Timing) =>
    JSON.stringify([
      text.text,
      timing.maxSize,
      text.color,
      text.background,
      text.font,
      text.align,
      text.stroke,
      text.shadow,
      text.spans,
      timing.typewriter,
      frameWidth,
      frameHeight,
      fontsOf(text).map((font) => fonts.loaded.has(font)),
    ])

  const rekey = () => {
    slots = slots.map((slot) => ({
      ...slot,
      key: keyOf(slot.text, slot.timing),
    }))
  }

  const drop = (key: string, raster: Raster) => {
    raster.texture.texture.destroy()
    bytes -= raster.texture.width * raster.texture.height * 4
    rasters.delete(key)
  }

  const prune = () => {
    const live = new Set(slots.map((slot) => slot.key))
    rasters.forEach((raster, key) => {
      if (!live.has(key)) drop(key, raster)
    })
  }

  const rasterOf = (slot: Slot) => {
    const cached = rasters.get(slot.key)
    if (cached) {
      cached.usedAt = tick
      return cached
    }
    const layout = layoutText(
      slot.text,
      slot.timing.maxSize,
      frameWidth,
      frameHeight,
      measure,
      resolver.familyOf,
      slot.timing.typewriter
    )
    const texture = pass.upload(
      rasterize(context, slot.text, layout),
      frameHeight
    )
    const raster = { texture, reveal: layout.reveal, usedAt: tick }
    rasters.set(slot.key, raster)
    bytes += texture.width * texture.height * 4
    evict()
    return raster
  }

  const evict = () => {
    if (bytes <= BUDGET_BYTES) return
    const stale = [...rasters].filter((entry) => entry[1].usedAt < tick)
    stale.sort((a, b) => a[1].usedAt - b[1].usedAt)
    stale.forEach(([key, raster]) => {
      if (bytes > BUDGET_BYTES) drop(key, raster)
    })
  }

  const quadAt = (index: number, texture: TextTexture) => {
    const quad = (quads[index] ??= {
      texture,
      centerX: 0,
      centerY: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      revealTop: 1,
      revealBottom: 1,
      revealRight: 1,
    })
    quad.texture = texture
    return quad
  }

  const fill = (quad: TextQuad, slot: Slot, raster: Raster, timeUs: number) => {
    place(placement, slot.text, slot.timing, timeUs)
    quad.centerX = placement.x
    quad.centerY = placement.y
    quad.scale = placement.scale
    quad.rotation = slot.text.rotation ?? 0
    quad.opacity = Math.min(1, Math.max(0, placement.opacity))
    const reveal = raster.reveal
    if (!reveal || placement.revealFraction >= 1) {
      quad.revealTop = 1
      quad.revealBottom = 1
      quad.revealRight = 1
      return
    }
    const characters = revealed(placement, reveal.count)
    const last = characters - 1
    const line = characters > 0 ? reveal.lineOf[last]! : 0
    quad.revealTop =
      characters >= reveal.count
        ? 1
        : reveal.tops[line]! / raster.texture.height
    quad.revealBottom = reveal.bottoms[line]! / raster.texture.height
    quad.revealRight =
      characters > 0 ? reveal.rights[last]! / raster.texture.width : 0
  }

  return {
    refresh() {
      rekey()
      prune()
      outdated = true
    },
    setTexts(texts: readonly EngineText[]) {
      slots = texts.map((text) => {
        const timing = timingOf(text)
        return { text, timing, key: keyOf(text, timing) }
      })
      prune()
    },
    update(timeUs: number, frame: FrameRect) {
      tick++
      let changed = outdated
      outdated = false
      if (
        Math.round(frame.width) !== frameWidth ||
        Math.round(frame.height) !== frameHeight
      ) {
        frameWidth = Math.round(frame.width)
        frameHeight = Math.round(frame.height)
        rekey()
        prune()
        changed = true
      }
      let visible = 0
      let upcoming: Slot | undefined
      for (let index = 0; index < slots.length; index++) {
        const slot = slots[index]!
        if (
          !upcoming &&
          slot.timing.startUs > timeUs &&
          slot.timing.startUs <= timeUs + LOOKAHEAD_US &&
          !rasters.has(slot.key)
        )
          upcoming = slot
        if (timeUs < slot.timing.startUs || timeUs >= slot.timing.endUs)
          continue
        const raster = rasterOf(slot)
        const quad = quadAt(visible, raster.texture)
        fill(quad, slot, raster, timeUs)
        if (quad.opacity <= 0) continue
        const motion = isMoving(slot.text, slot.timing, timeUs)
        if (shown[visible] !== slot || motion || moving[visible]) changed = true
        shown[visible] = slot
        moving[visible] = motion
        visible++
      }
      if (visible !== count) changed = true
      count = visible
      if (upcoming) rasterOf(upcoming)
      return changed
    },
    encode(target: GPURenderPassEncoder, frame: FrameRect) {
      pass.encode(target, frame, quads, count)
    },
    takeMissing() {
      if (resolver.missing.size === reported) return NONE
      reported = resolver.missing.size
      return [...resolver.missing]
    },
    get bytes() {
      return bytes
    },
    dispose() {
      rasters.forEach((raster) => raster.texture.texture.destroy())
      rasters.clear()
      pass.dispose()
    },
  }
}

const fontsOf = (text: EngineText) => [
  text.font,
  ...text.spans.flatMap((span) => (span.font ? [span.font] : [])),
]
