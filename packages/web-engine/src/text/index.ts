import type { EngineText } from '@trimo/core'
import {
  blurStep,
  colorChannels,
  HALO_RADIUS,
  isGlowing,
  sigmaOf,
} from './effects.ts'
import { createFontResolver } from './families.ts'
import type { FontStore } from './fonts.ts'
import { layoutText } from './layout.ts'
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
  type Timing,
  timingOf,
} from './placement.ts'
import { createQuad, fillQuad, type Raster } from './quad.ts'
import {
  blurred,
  canvasMeasure,
  createTextCanvas,
  rasterize,
  rasterizeGlyphs,
} from './raster.ts'

export type { FrameRect, TextQuad, TextTexture } from './pass.ts'

const LOOKAHEAD_US = 1_500_000
const BUDGET_BYTES = 64 * 1024 * 1024
const NONE: readonly string[] = []

type Slot = { text: EngineText; timing: Timing; key: string }

const bytesOf = (texture: TextTexture) =>
  texture.width * texture.height * 4 * (texture.halo ? 2 : 1)

const destroy = (raster: Raster) => {
  raster.texture.texture.destroy()
  raster.texture.halo?.destroy()
}

export type TextLayers = ReturnType<typeof createTextLayers>

export const createTextLayers = (
  device: GPUDevice,
  format: GPUTextureFormat,
  fonts: FontStore
) => {
  const pass = createTextPass(device, format)
  const context = createTextCanvas()
  const effects = createTextCanvas()
  const measure = canvasMeasure(createTextCanvas())
  const resolver = createFontResolver(fonts.loaded, fonts.isPending)
  const rasters = new Map<string, Raster>()
  const placement = createPlacement()
  const cut = { shown: 0, next: 0, nextOpacity: 0 }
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
      text.box,
      text.font,
      text.align,
      text.stroke,
      text.shadow,
      text.spans,
      timing.reveals,
      text.animIn.kind,
      text.animOut.kind,
      text.animLoop.kind,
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
    destroy(raster)
    bytes -= bytesOf(raster.texture)
    rasters.delete(key)
  }

  const prune = () => {
    const live = new Set(slots.map((slot) => slot.key))
    rasters.forEach((raster, key) => {
      if (!live.has(raster.base)) drop(key, raster)
    })
  }

  const rasterOf = (slot: Slot, step: number) => {
    const key = step ? `${slot.key}:${step}` : slot.key
    const cached = rasters.get(key)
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
      slot.timing.reveals
    )
    const sharp = rasterize(context, slot.text, layout)
    const texture = pass.upload(
      step ? blurred(effects, sharp, sigmaOf(step, layout.fontSize)) : sharp
    )
    const halo =
      step === 0 && isGlowing(slot.text)
        ? pass.upload(
            blurred(
              effects,
              rasterizeGlyphs(context, slot.text, layout),
              (layout.fontSize * HALO_RADIUS) / 2
            )
          )
        : undefined
    const raster = {
      base: slot.key,
      texture: {
        texture,
        width: layout.width,
        height: layout.height,
        frameHeight,
        ...(halo && { halo }),
      },
      reveal: layout.reveal,
      fontSize: layout.fontSize,
      color: colorChannels(slot.text.color),
      usedAt: tick,
    }
    rasters.set(key, raster)
    bytes += bytesOf(raster.texture)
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
        place(placement, slot.text, slot.timing, timeUs)
        const raster = rasterOf(slot, blurStep(placement.blur))
        const quad = (quads[visible] ??= createQuad(raster))
        fillQuad(quad, raster, placement, slot.text.rotation ?? 0, cut)
        if (quad.opacity <= 0) continue
        const motion = isMoving(slot.text, slot.timing, timeUs)
        if (shown[visible] !== slot || motion || moving[visible]) changed = true
        shown[visible] = slot
        moving[visible] = motion
        visible++
      }
      if (visible !== count) changed = true
      count = visible
      if (upcoming) rasterOf(upcoming, 0)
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
      rasters.forEach(destroy)
      rasters.clear()
      pass.dispose()
    },
  }
}

const fontsOf = (text: EngineText) => [
  text.font,
  ...text.spans.flatMap((span) => (span.font ? [span.font] : [])),
]
