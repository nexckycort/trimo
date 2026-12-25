import { $ } from 'bun'

export type Point = { x: number; y: number }
export type Color = readonly [number, number, number]

const MASK = { width: 270, height: 480 }

export const hash = (index: number, salt: number) => {
  const mixed = Math.imul(index ^ (salt * 374_761_393), 668_265_263)
  const folded = Math.imul(mixed ^ (mixed >>> 13), 1_274_126_177)
  return ((folded ^ (folded >>> 16)) >>> 0) / 2 ** 32
}

export const glyphPoints = async (
  lines: readonly string[],
  size: number,
  count: number,
  salt: number
): Promise<Point[]> => {
  const font = new URL(
    '../../apps/mobile/modules/trimo-engine/fonts/Anton-Regular.ttf',
    import.meta.url
  ).pathname
  const drawn = lines
    .map(
      (line, index) =>
        `drawtext=fontfile=${font}:text=${line}:fontcolor=white:fontsize=${size}:x=(w-tw)/2:y=(h-th)/2+${(index - (lines.length - 1) / 2) * size * 0.98}`
    )
    .join(',')
  const mask = new Uint8Array(
    await $`ffmpeg -loglevel error -f lavfi -i color=black:s=${MASK.width}x${MASK.height} -frames:v 1 -vf ${drawn} -f rawvideo -pix_fmt gray -`.arrayBuffer()
  )
  const inside = (x: number, y: number) => mask[y * MASK.width + x]! > 127
  const cells = Array.from(mask, (_, index) => index).filter((index) =>
    inside(index % MASK.width, Math.floor(index / MASK.width))
  )
  const edges = cells.filter((index) => {
    const x = index % MASK.width
    const y = Math.floor(index / MASK.width)
    return !(
      inside(x - 2, y) &&
      inside(x + 2, y) &&
      inside(x, y - 2) &&
      inside(x, y + 2)
    )
  })
  return Array.from({ length: count }, (_, index) => {
    const from = hash(index, salt) < 0.62 ? edges : cells
    const cell = from[Math.floor(hash(index, salt + 1) * from.length)]!
    return {
      x: ((cell % MASK.width) + hash(index, salt + 2)) / MASK.width,
      y: (Math.floor(cell / MASK.width) + hash(index, salt + 3)) / MASK.height,
    }
  })
}

export const createCanvas = (width: number, height: number) => {
  const light = new Float32Array(width * height * 3)
  const radius = width / 1080
  const glows = [
    { step: 4, blur: Math.round(4 * radius), gain: 0.55 },
    { step: 8, blur: Math.round(11 * radius), gain: 0.5 },
  ]
  const pixels = new Uint8Array(width * height * 3)

  const dot = (
    x: number,
    y: number,
    energy: number,
    color: Color,
    size = 1
  ) => {
    const reach = Math.max(0.75, 2.3 * radius * size)
    const cx = x * width
    const cy = y * height
    const left = Math.max(0, Math.ceil(cx - reach * 1.6))
    const right = Math.min(width - 1, Math.floor(cx + reach * 1.6))
    const top = Math.max(0, Math.ceil(cy - reach * 1.6))
    const bottom = Math.min(height - 1, Math.floor(cy + reach * 1.6))
    for (let py = top; py <= bottom; py++)
      for (let px = left; px <= right; px++) {
        const distance = ((px - cx) ** 2 + (py - cy) ** 2) / reach ** 2
        const amount = energy * Math.exp(-distance * 1.4)
        const at = (py * width + px) * 3
        light[at]! += amount * color[0]
        light[at + 1]! += amount * color[1]
        light[at + 2]! += amount * color[2]
      }
  }

  const develop = (sky: (y: number) => Color, flash: number) => {
    const bloom = glows.map((glow) => blurred(light, width, height, glow))
    for (let y = 0; y < height; y++) {
      const base = sky(y / height)
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 3
        const grain = (hash(at, 7) - 0.5) * 1.2
        for (let channel = 0; channel < 3; channel++) {
          const glow = bloom.reduce(
            (sum, layer) => sum + sample(layer, x, y, channel),
            0
          )
          const value = light[at + channel]! + glow + base[channel]! + flash
          pixels[at + channel] = Math.max(
            0,
            Math.min(255, 255 * (1 - Math.exp(-value * 1.5)) + grain)
          )
        }
      }
    }
    light.fill(0)
    return pixels
  }

  return { dot, develop }
}

type Glow = { step: number; blur: number; gain: number }
type Layer = { data: Float32Array; width: number; height: number; step: number }

const blurred = (
  light: Float32Array,
  width: number,
  height: number,
  glow: Glow
): Layer => {
  const small = {
    width: Math.ceil(width / glow.step),
    height: Math.ceil(height / glow.step),
  }
  const first = new Float32Array(small.width * small.height * 3)
  const second = new Float32Array(first.length)
  const share = glow.gain / glow.step
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 3
      const to =
        (Math.floor(y / glow.step) * small.width + Math.floor(x / glow.step)) *
        3
      first[to]! += light[from]! * share
      first[to + 1]! += light[from + 1]! * share
      first[to + 2]! += light[from + 2]! * share
    }
  for (let pass = 0; pass < 4; pass++) {
    smear(
      first,
      second,
      small.height,
      small.width,
      3,
      small.width * 3,
      glow.blur
    )
    smear(
      second,
      first,
      small.width,
      small.height,
      small.width * 3,
      3,
      glow.blur
    )
  }
  return { data: first, ...small, step: glow.step }
}

const smear = (
  from: Float32Array,
  to: Float32Array,
  lines: number,
  length: number,
  along: number,
  across: number,
  blur: number
) => {
  const reach = Math.max(1, blur)
  for (let line = 0; line < lines; line++)
    for (let channel = 0; channel < 3; channel++) {
      const base = line * across + channel
      const state = { sum: 0 }
      for (let at = 0; at < reach && at < length; at++)
        state.sum += from[base + at * along]!
      for (let at = 0; at < length; at++) {
        if (at + reach < length) state.sum += from[base + (at + reach) * along]!
        if (at - reach - 1 >= 0)
          state.sum -= from[base + (at - reach - 1) * along]!
        to[base + at * along] = state.sum / (reach * 2 + 1)
      }
    }
}

const sample = (layer: Layer, x: number, y: number, channel: number) => {
  const sx = Math.max(0, (x + 0.5) / layer.step - 0.5)
  const sy = Math.max(0, (y + 0.5) / layer.step - 0.5)
  const left = Math.min(layer.width - 1, Math.floor(sx))
  const top = Math.min(layer.height - 1, Math.floor(sy))
  const right = Math.min(layer.width - 1, left + 1)
  const bottom = Math.min(layer.height - 1, top + 1)
  const fx = sx - left
  const fy = sy - top
  const at = (px: number, py: number) =>
    layer.data[(py * layer.width + px) * 3 + channel]!
  return (
    (at(left, top) * (1 - fx) + at(right, top) * fx) * (1 - fy) +
    (at(left, bottom) * (1 - fx) + at(right, bottom) * fx) * fy
  )
}
