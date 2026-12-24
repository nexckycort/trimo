import {
  type Background,
  type EngineOverlay,
  type EngineSegment,
  type Stabilization,
  type Transform,
  transformAtOffset,
} from '@trimo/core'
import { GLITCH_SHIFT, GLITCH_SLICES, GLITCH_SPLIT } from '../transition.ts'
import { maskReference } from './mask-reference.test-support.ts'
import { type GoldenScene, type Pattern, PATTERNS } from './scenes.ts'

type Rgb = [number, number, number]
type Picture = (x: number, y: number) => Rgb
type Affine = [number, number, number, number, number, number]

const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [1, 1, 1]

export const renderReference = (scene: GoldenScene) => {
  const width = scene.width
  const height = scene.height
  const picture = composite(scene)
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const color = picture(x + 0.5, y + 0.5)
      const offset = (y * width + x) * 4
      pixels[offset] = color[0] * 255
      pixels[offset + 1] = color[1] * 255
      pixels[offset + 2] = color[2] * 255
      pixels[offset + 3] = 255
    }
  return pixels
}

const composite = (scene: GoldenScene): Picture => {
  const timeline = scene.timeline
  const t = scene.timeUs
  const visible = timeline.segments.filter(
    (segment) =>
      segment.startUs <= t && t < segment.startUs + segment.outUs - segment.inUs
  )
  const backdrop = background(timeline.background)
  const framed = visible.map((segment) =>
    effected(scene, segment, frame(scene, segment, backdrop))
  )
  const first = visible[0]
  const second = visible[1]
  const main =
    first && second && first.transition && framed[0] && framed[1]
      ? transition(
          first.transition.kind,
          (t - second.startUs) /
            (first.startUs + first.outUs - first.inUs - second.startUs),
          framed[0],
          framed[1],
          scene
        )
      : (framed.at(-1) ?? ((x, y) => backdrop(x, y, scene, undefined)))
  const layered = timeline.overlays
    .filter(
      (overlay) =>
        overlay.startUs <= t &&
        t < overlay.startUs + overlay.outUs - overlay.inUs
    )
    .reduce((below, overlay) => layer(scene, overlay, below), main)
  const warm = timeline.filters.find(
    (filter) =>
      filter.kind === 'warm' && t >= filter.startUs && t < filter.endUs
  )
  if (!warm) return layered
  return (x, y) => {
    const color = layered(x, y)
    return [
      color[0] * (1 + 0.08 * warm.intensity),
      color[1],
      color[2] * (1 - 0.14 * warm.intensity),
    ]
  }
}

const fract = (value: number) => value - Math.floor(value)

// The deterministic effects of ClipEffects.kt, ClipEffects.swift and effect.ts.
const effected = (
  scene: GoldenScene,
  segment: EngineSegment,
  picture: Picture
): Picture => {
  const effect = segment.effect
  if (!effect) return picture
  const width = scene.width
  const height = scene.height
  const k = effect.intensity
  const t = Math.max(0, scene.timeUs - segment.startUs) / 1_000_000
  const tap = (u: number, v: number) =>
    picture(
      Math.min(1, Math.max(0, u)) * width,
      Math.min(1, Math.max(0, v)) * height
    )
  return (x, y) => {
    const u = x / width
    const v = y / height
    if (effect.kind === 'shake') {
      const amount = 0.035 * k
      const dx =
        amount * (0.6 * Math.sin(t * 41) + 0.4 * Math.sin(t * 27 + 1.7))
      const dy =
        amount * (0.6 * Math.sin(t * 37 + 0.5) + 0.4 * Math.sin(t * 23 + 2.9))
      const zoom = 1 - 2 * amount
      return tap((u - 0.5) * zoom + 0.5 + dx, (v - 0.5) * zoom + 0.5 + dy)
    }
    if (effect.kind === 'flash') {
      const decay = (1 - fract(t / 0.8)) ** 4
      return mix(tap(u, v), [1, 1, 1], k * decay)
    }
    if (effect.kind === 'zoomPulse') {
      const zoom = 1 + 0.18 * k * (1 - fract(t / 0.6)) ** 3
      return tap((u - 0.5) / zoom + 0.5, (v - 0.5) / zoom + 0.5)
    }
    if (effect.kind === 'motionBlur') {
      const sum: Rgb = [0, 0, 0]
      for (let i = 0; i < 9; i++) {
        const color = tap(u + (i / 8 - 0.5) * 0.05 * k, v)
        sum[0] += color[0] / 9
        sum[1] += color[1] / 9
        sum[2] += color[2] / 9
      }
      return sum
    }
    if (effect.kind === 'vignette') {
      const aspect = width / height
      const reach =
        Math.hypot((u - 0.5) * aspect, v - 0.5) / Math.hypot(0.5 * aspect, 0.5)
      return mix(tap(u, v), BLACK, 0.85 * k * smoothstep(0.35, 1, reach))
    }
    if (effect.kind === 'mirror')
      return mix(tap(u, v), tap(0.5 - Math.abs(u - 0.5), v), k)
    return tap(u, v)
  }
}

type Backdrop = (
  x: number,
  y: number,
  scene: GoldenScene,
  pattern: Pattern | undefined
) => Rgb

const background = (look: Background): Backdrop => {
  if (look.kind === 'color') {
    const rgb = Number.parseInt(look.color.slice(1), 16)
    const color: Rgb = [
      (rgb >> 16) / 255,
      ((rgb >> 8) & 255) / 255,
      (rgb & 255) / 255,
    ]
    return () => color
  }
  return (x, y, scene, pattern) => {
    if (!pattern) return BLACK
    const fill = Math.max(
      scene.width / pattern.width,
      scene.height / pattern.height
    )
    return sample(
      pattern,
      ((x - scene.width / 2) / fill + pattern.width / 2) / pattern.width,
      ((y - scene.height / 2) / fill + pattern.height / 2) / pattern.height
    )
  }
}

const frame = (
  scene: GoldenScene,
  segment: EngineSegment,
  backdrop: Backdrop
): Picture => {
  const pattern = stabilizedPattern(
    PATTERNS[segment.uri]!,
    scene.stabilizations?.[segment.stabilize?.uri ?? '']
  )
  const values = transformAtOffset(segment, scene.timeUs - segment.startUs)
  const crop = segment.crop
  const cropX = pattern.width * crop.left
  const cropY = pattern.height * crop.top
  const cropWidth = pattern.width * Math.max(0.01, 1 - crop.left - crop.right)
  const cropHeight = pattern.height * Math.max(0.01, 1 - crop.top - crop.bottom)
  const fit =
    Math.min(scene.width / cropWidth, scene.height / cropHeight) *
    Math.max(values.scale, 0.01)
  const placement = chain(
    translate(-(cropX + cropWidth / 2), -(cropY + cropHeight / 2)),
    scale(segment.flipX ? -fit : fit, segment.flipY ? -fit : fit),
    rotate(values.rotation),
    translate(values.x * scene.width, values.y * scene.height)
  )
  const inverse = invert(placement)
  const mask = scene.masks[segment.clipId]
  const kept = mask ? maskReference(mask, cropWidth, cropHeight) : () => 1
  return (x, y) => {
    const [sx, sy] = apply(inverse, x, y)
    const behind = backdrop(x, y, scene, pattern)
    if (
      sx < cropX ||
      sx > cropX + cropWidth ||
      sy < cropY ||
      sy > cropY + cropHeight
    )
      return behind
    const color = pattern.color(
      clampUv(sx / pattern.width, pattern.width),
      clampUv(sy / pattern.height, pattern.height)
    )
    return mix(
      behind,
      brighten(color, segment.adjust.brightness),
      color[3] *
        values.opacity *
        kept(
          segment.flipX ? cropX + cropWidth - sx : sx - cropX,
          segment.flipY ? cropY + cropHeight - sy : sy - cropY
        )
    )
  }
}

const stabilizedPattern = (
  pattern: Pattern,
  file: Stabilization | undefined
): Pattern => {
  if (!file) return pattern
  const aspect = pattern.width / pattern.height
  const turn = file.rotation[0]!
  const zoom = file.zoom * file.scale[0]!
  return {
    ...pattern,
    color: (u, v) => {
      const x = (u - 0.5 - file.tx[0]!) * aspect
      const y = v - 0.5 - file.ty[0]!
      return pattern.color(
        clampUv(
          0.5 + (Math.cos(turn) * x + Math.sin(turn) * y) / zoom / aspect,
          pattern.width
        ),
        clampUv(
          0.5 + (Math.cos(turn) * y - Math.sin(turn) * x) / zoom,
          pattern.height
        )
      )
    },
  }
}

const transition = (
  kind: string,
  progress: number,
  from: Picture,
  to: Picture,
  scene: GoldenScene
): Picture => {
  const p = progress
  const width = scene.width
  const height = scene.height
  const shifted =
    (picture: Picture, dx: number, dy: number): Picture =>
    (x, y) => {
      const sx = x - dx
      const sy = y - dy
      return sx < 0 || sx > width || sy < 0 || sy > height
        ? BLACK
        : picture(sx, sy)
    }
  const scaled =
    (picture: Picture, factor: number): Picture =>
    (x, y) =>
      picture(
        width / 2 + (x - width / 2) / factor,
        height / 2 + (y - height / 2) / factor
      )
  const over = (
    top: Picture,
    bottom: Picture,
    dx: number,
    dy: number
  ): Picture => {
    const placed = shifted(top, dx, dy)
    return (x, y) => {
      const sx = x - dx
      const sy = y - dy
      return sx < 0 || sx > width || sy < 0 || sy > height
        ? bottom(x, y)
        : placed(x, y)
    }
  }
  const turned =
    (picture: Picture, turn: number, factor: number): Picture =>
    (x, y) => {
      const dx = x - width / 2
      const dy = y - height / 2
      const sx = (Math.cos(turn) * dx + Math.sin(turn) * dy) / factor
      const sy = (Math.cos(turn) * dy - Math.sin(turn) * dx) / factor
      return Math.abs(sx) > width / 2 || Math.abs(sy) > height / 2
        ? BLACK
        : picture(width / 2 + sx, height / 2 + sy)
    }
  if (kind === 'fade' || kind === 'flash') {
    const through = kind === 'flash' ? WHITE : BLACK
    return (x, y) =>
      p < 0.5
        ? mix(from(x, y), through, 2 * p)
        : mix(through, to(x, y), 2 * p - 1)
  }
  if (kind === 'slideLeft')
    return over(to, shifted(from, -p * width, 0), (1 - p) * width, 0)
  if (kind === 'slideRight')
    return over(to, shifted(from, p * width, 0), -(1 - p) * width, 0)
  if (kind === 'slideUp')
    return over(to, shifted(from, 0, -p * height), 0, (1 - p) * height)
  if (kind === 'slideDown')
    return over(to, shifted(from, 0, p * height), 0, -(1 - p) * height)
  if (kind === 'zoomIn') return dissolve(scaled(from, 1 + p), to, p)
  if (kind === 'zoomBlur')
    return dissolve(scaled(from, 1 + p), scaled(to, 2 - p), p)
  if (kind === 'spin') {
    const factor = 1 - 0.5 * Math.sin(Math.PI * p)
    return dissolve(
      turned(from, Math.PI * p, factor),
      turned(to, Math.PI * p - Math.PI, factor),
      p
    )
  }
  if (kind === 'glitch') {
    const strength = 1 - Math.abs(2 * p - 1)
    const step = Math.min(Math.floor(p * 10), 9)
    const picture = p < 0.5 ? from : to
    const split = GLITCH_SPLIT * strength * width
    const at = (x: number, y: number) =>
      picture(Math.min(width, Math.max(0, x)), y)
    return (x, y) => {
      const slice = Math.min(
        Math.floor((y / height) * GLITCH_SLICES),
        GLITCH_SLICES - 1
      )
      const jitter = ((slice * 0.754877 + step * 0.56984) % 1) * 2 - 1
      const sx = x + jitter * GLITCH_SHIFT * strength * width
      return [at(sx + split, y)[0], at(sx, y)[1], at(sx - split, y)[2]]
    }
  }
  if (kind === 'zoomOut') return dissolve(from, scaled(to, 2 - p), p)
  if (kind === 'wipe') {
    const edge = (-0.02 + p * 1.04) * width
    return (x, y) =>
      mix(
        from(x, y),
        to(x, y),
        1 - smoothstep(edge - 0.02 * width, edge + 0.02 * width, x)
      )
  }
  return dissolve(from, to, p)
}

const dissolve =
  (from: Picture, to: Picture, p: number): Picture =>
  (x, y) =>
    mix(from(x, y), to(x, y), p)

const layer = (
  scene: GoldenScene,
  overlay: EngineOverlay,
  below: Picture
): Picture => {
  const pattern = PATTERNS[overlay.uri]!
  const values: Transform = transformAtOffset(
    overlay,
    scene.timeUs - overlay.startUs
  )
  const factor = (values.scale * scene.width) / pattern.width
  const inverse = invert(
    chain(
      translate(-pattern.width / 2, -pattern.height / 2),
      scale(factor, factor),
      rotate(values.rotation),
      translate(values.x * scene.width, values.y * scene.height)
    )
  )
  return (x, y) => {
    const base = below(x, y)
    const [sx, sy] = apply(inverse, x, y)
    if (sx < 0 || sx > pattern.width || sy < 0 || sy > pattern.height)
      return base
    const color = pattern.color(
      clampUv(sx / pattern.width, pattern.width),
      clampUv(sy / pattern.height, pattern.height)
    )
    const top = brighten(color, overlay.adjust.brightness)
    const cut = overlay.cutout
      ? cutoutCoverage(
          PATTERNS[overlay.cutout.uri]!,
          sx / pattern.width,
          sy / pattern.height,
          overlay.cutout.feather
        )
      : 1
    return mix(
      base,
      blend(overlay.blend, base, top),
      color[3] * values.opacity * cut
    )
  }
}

const cutoutCoverage = (
  matte: Pattern,
  u: number,
  v: number,
  feather: number
) => {
  const ramp = 0.05 + feather * 0.35
  const luma = matte.color(clampUv(u, matte.width), clampUv(v, matte.height))[0]
  return Math.min(1, Math.max(0, (luma - (0.5 - ramp)) * (0.5 / ramp)))
}

const brighten = (color: readonly number[], brightness: number): Rgb => {
  const offset = brightness * 0.25
  return [
    Math.min(1, Math.max(0, color[0]! + offset)),
    Math.min(1, Math.max(0, color[1]! + offset)),
    Math.min(1, Math.max(0, color[2]! + offset)),
  ]
}

const blend = (mode: string, base: Rgb, top: Rgb): Rgb => [
  blendChannel(mode, base[0], top[0]),
  blendChannel(mode, base[1], top[1]),
  blendChannel(mode, base[2], top[2]),
]

const blendChannel = (mode: string, b: number, s: number) => {
  if (mode === 'multiply') return b * s
  if (mode === 'screen') return b + s - b * s
  if (mode === 'overlay')
    return b <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)
  if (mode === 'lighten') return Math.max(b, s)
  if (mode === 'darken') return Math.min(b, s)
  return s
}

const sample = (pattern: Pattern, u: number, v: number): Rgb => {
  const color = pattern.color(
    clampUv(u, pattern.width),
    clampUv(v, pattern.height)
  )
  return [color[0] * color[3], color[1] * color[3], color[2] * color[3]]
}

const clampUv = (value: number, size: number) =>
  Math.min(1 - 0.5 / size, Math.max(0.5 / size, value))

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

const translate = (x: number, y: number): Affine => [1, 0, 0, 1, x, y]
const scale = (x: number, y: number): Affine => [x, 0, 0, y, 0, 0]
const rotate = (degrees: number): Affine => {
  const radians = (degrees * Math.PI) / 180
  return [
    Math.cos(radians),
    Math.sin(radians),
    -Math.sin(radians),
    Math.cos(radians),
    0,
    0,
  ]
}

const concat = (m: Affine, n: Affine): Affine => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
]

const chain = (...steps: Affine[]) => steps.reduce(concat)

const invert = (m: Affine): Affine => {
  const det = m[0] * m[3] - m[1] * m[2]
  return [
    m[3] / det,
    -m[1] / det,
    -m[2] / det,
    m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ]
}

const apply = (m: Affine, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
]
