import type { GraphicShape } from './graphic-shapes.ts'

export const MOTION_PRESETS = [
  'title',
  'lowerThird',
  'credits',
  'telemetry',
  'route',
  'waveform',
] as const
export type MotionPreset = (typeof MOTION_PRESETS)[number]
export type MotionInput = {
  preset: MotionPreset
  title: string
  subtitle?: string
  startUs: number
  durationUs: number
  aspect?: number
  accent?: string
  points?: readonly { x: number; y: number }[]
  samples?: readonly number[]
}
export type MotionText = {
  text: string
  x: number
  y: number
  size: number
  color: string
  font: string
  background: boolean
  shadow: boolean
  animIn: { kind: 'fade' | 'slideUp' | 'pop'; durationUs: number }
  animOut: { kind: 'fade'; durationUs: number }
}
export type MotionFrame = {
  offsetUs: number
  x: number
  y: number
  scale: number
  opacity: number
  rotation: number
}
export type MotionGraphic = {
  name: string
  shapes: GraphicShape[]
  frames: MotionFrame[]
}
export type MotionScene = {
  startUs: number
  durationUs: number
  texts: MotionText[]
  graphics: MotionGraphic[]
}
const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
const coord = (n: number) => Math.round(32 + n * 448)
const frame = (
  offsetUs: number,
  x: number,
  y: number,
  scale: number,
  opacity = 1
): MotionFrame => ({ offsetUs, x, y, scale, opacity, rotation: 0 })

export function buildMotionScene(input: MotionInput): MotionScene {
  const accent = input.accent ?? '#ffb454'
  if (
    !MOTION_PRESETS.includes(input.preset) ||
    !Number.isSafeInteger(input.startUs) ||
    input.startUs < 0 ||
    !Number.isSafeInteger(input.durationUs) ||
    input.durationUs < 500_000 ||
    input.durationUs > 60_000_000 ||
    !Number.isSafeInteger(input.startUs + input.durationUs)
  )
    throw new Error('Invalid motion preset or timing (0.5–60 seconds)')
  if (
    typeof input.title !== 'string' ||
    !input.title.trim() ||
    input.title.length > 200 ||
    (input.subtitle !== undefined &&
      (typeof input.subtitle !== 'string' || input.subtitle.length > 300)) ||
    !/^#[0-9a-f]{6}$/i.test(accent)
  )
    throw new Error('Invalid motion text or accent color')
  const aspect = input.aspect ?? 1
  if (!Number.isFinite(aspect) || aspect < 0.1 || aspect > 10)
    throw new Error('Invalid canvas aspect')
  const graphicScale = Math.min(0.65, 0.65 / aspect)
  const animationUs = Math.min(400_000, Math.floor(input.durationUs / 3))
  const texts: MotionText[] = []
  const graphics: MotionGraphic[] = []
  const text = (
    value: string | undefined,
    x: number,
    y: number,
    size: number,
    color: string,
    kind: MotionText['animIn']['kind'] = 'slideUp',
    font = 'Poppins-Bold'
  ) => {
    if (!value?.trim()) return
    texts.push({
      text: value,
      x,
      y,
      size,
      color,
      font,
      background: false,
      shadow: true,
      animIn: { kind, durationUs: animationUs },
      animOut: { kind: 'fade', durationUs: animationUs },
    })
  }
  const last = input.durationUs - 1
  if (input.preset === 'title' || input.preset === 'credits') {
    text(
      input.title,
      0.5,
      0.43,
      input.preset === 'title' ? 0.095 : 0.065,
      '#ffffff',
      'fade'
    )
    text(input.subtitle, 0.5, 0.57, 0.04, accent, 'fade', 'system')
    return {
      startUs: input.startUs,
      durationUs: input.durationUs,
      texts,
      graphics,
    }
  }
  if (input.preset === 'lowerThird' || input.preset === 'telemetry') {
    text(input.title, 0.5, 0.73, 0.065, '#ffffff', 'slideUp')
    text(input.subtitle, 0.5, 0.83, 0.036, accent, 'fade', 'system')
    return {
      startUs: input.startUs,
      durationUs: input.durationUs,
      texts,
      graphics,
    }
  }
  if (input.preset === 'route') {
    const points = input.points ?? []
    if (
      points.length < 2 ||
      points.length > 40 ||
      (points.length - 1) * 51_000 > input.durationUs - 1 ||
      !points.every((p) => unit(p.x) && unit(p.y))
    )
      throw new Error(
        'Route requires 2–40 normalized points spaced at least 51 ms apart'
      )
    const path = points.map((p) => ({ x: coord(p.x), y: coord(p.y) }))
    graphics.push({
      name: 'route',
      shapes: [
        { kind: 'polyline', color: '#20252d', width: 18, points: path },
        { kind: 'polyline', color: accent, width: 9, points: path },
      ],
      frames: [
        frame(0, 0.5, 0.47, graphicScale),
        frame(last, 0.5, 0.47, graphicScale),
      ],
    })
    const locations = points.map((p) => ({
      x: 0.5 + (coord(p.x) / 512 - 0.5) * graphicScale,
      y: 0.47 + (coord(p.y) / 512 - 0.5) * graphicScale * aspect,
    }))
    graphics.push({
      name: 'marker',
      shapes: [
        { kind: 'ellipse', color: accent, cx: 256, cy: 256, rx: 180, ry: 180 },
        {
          kind: 'ring',
          color: '#ffffff',
          cx: 256,
          cy: 256,
          rx: 180,
          ry: 180,
          width: 55,
        },
      ],
      frames: locations.map((p, i) =>
        frame(Math.round((i * last) / (locations.length - 1)), p.x, p.y, 0.06)
      ),
    })
    text(input.title, 0.5, 0.13, 0.055, '#ffffff')
    text(input.subtitle, 0.5, 0.87, 0.036, accent, 'fade', 'system')
    return {
      startUs: input.startUs,
      durationUs: input.durationUs,
      texts,
      graphics,
    }
  }
  const samples = input.samples ?? []
  if (samples.length < 2 || samples.length > 64 || !samples.every(unit))
    throw new Error('Waveform requires 2–64 normalized amplitude samples')
  const step = 448 / samples.length
  const bars = samples.map((n, i): GraphicShape => {
    const height = Math.max(4, Math.round(n * 300))
    return {
      kind: 'rect',
      color: accent,
      x: Math.round(32 + i * step),
      y: 256 - height / 2,
      width: Math.max(2, Math.floor(step * 0.65)),
      height,
      radius: 2,
    }
  })
  graphics.push({
    name: 'waveform',
    shapes: bars,
    frames: [
      frame(0, 0.5, 0.52, graphicScale, 0),
      frame(animationUs, 0.5, 0.52, graphicScale),
      frame(last, 0.5, 0.52, graphicScale),
    ],
  })
  text(input.title, 0.5, 0.2, 0.06, '#ffffff')
  text(input.subtitle, 0.5, 0.79, 0.035, accent, 'fade', 'system')
  return {
    startUs: input.startUs,
    durationUs: input.durationUs,
    texts,
    graphics,
  }
}

export const motionEase = (t: number) => {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}
const wrapDegrees = (degrees: number) =>
  degrees > 180 ? degrees - 360 : degrees < -180 ? degrees + 360 : degrees
export function evaluateMotionGraphic(
  graphic: MotionGraphic,
  offsetUs: number
): MotionFrame {
  const first = graphic.frames[0]!
  const last = graphic.frames.at(-1)!
  if (offsetUs <= first.offsetUs) return first
  if (offsetUs >= last.offsetUs) return last
  const right = graphic.frames.findIndex((f) => f.offsetUs >= offsetUs)
  const a = graphic.frames[right - 1]!,
    b = graphic.frames[right]!
  if (offsetUs === b.offsetUs) return b
  const t = (offsetUs - a.offsetUs) / (b.offsetUs - a.offsetUs)
  const lerp = (x: number, y: number) => x + (y - x) * t
  const rotation = wrapDegrees(
    a.rotation + wrapDegrees(b.rotation - a.rotation) * t
  )
  return {
    ...frame(
      offsetUs,
      lerp(a.x, b.x),
      lerp(a.y, b.y),
      lerp(a.scale, b.scale),
      lerp(a.opacity, b.opacity)
    ),
    rotation,
  }
}
