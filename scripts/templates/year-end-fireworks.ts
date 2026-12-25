import {
  type Color,
  createCanvas,
  glyphPoints,
  hash,
  type Point,
} from './sparks.ts'

const width = 720
const height = 1280
const FPS = 30
const LENGTH_S = 6
const MIDNIGHT = 3
const WRITTEN = 4.1
const SPARKS = 5200
const FALLING = 2600
const SHUTTER_S = 0.022
const BLUR = 9
const RAY_STEPS = 70
const ASPECT = 9 / 16

const GOLD: Color = [1, 0.62, 0.2]
const EMBER: Color = [1, 0.36, 0.09]
const PEARL: Color = [1, 0.88, 0.7]
const CORAL: Color = [1, 0.22, 0.26]
const SKY: Color = [0.25, 0.62, 1]
const VIOLET: Color = [0.68, 0.3, 1]

const CENTER = { x: 0.5, y: 0.47 }
const digits = await Promise.all(
  ['3', '2', '1'].map((digit, index) =>
    glyphPoints([digit], 300, SPARKS, 10 + index * 10)
  )
)
const year = await glyphPoints(['20', '27'], 172, SPARKS, 50)

const SHELLS = [
  { at: 3, x: 0.5, y: 0.47, reach: 1.05, color: GOLD, rays: 260 },
  { at: 3.14, x: 0.24, y: 0.17, reach: 0.44, color: CORAL, rays: 120 },
  { at: 3.34, x: 0.79, y: 0.2, reach: 0.46, color: SKY, rays: 120 },
  { at: 3.5, x: 0.3, y: 0.83, reach: 0.4, color: VIOLET, rays: 110 },
  { at: 3.75, x: 0.76, y: 0.84, reach: 0.4, color: CORAL, rays: 110 },
  { at: 4, x: 0.5, y: 0.11, reach: 0.5, color: PEARL, rays: 140 },
  { at: 4.25, x: 0.16, y: 0.13, reach: 0.4, color: SKY, rays: 110 },
  { at: 4.5, x: 0.84, y: 0.12, reach: 0.46, color: CORAL, rays: 120 },
  { at: 4.62, x: 0.5, y: 0.9, reach: 0.42, color: GOLD, rays: 120 },
  { at: 5, x: 0.22, y: 0.12, reach: 0.48, color: GOLD, rays: 130 },
  { at: 5.12, x: 0.82, y: 0.87, reach: 0.4, color: SKY, rays: 110 },
  { at: 5.4, x: 0.68, y: 0.1, reach: 0.5, color: VIOLET, rays: 130 },
] as const

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const settle = (value: number) => 1 - (1 - clamp(value)) ** 4
const glide = (value: number) => {
  const at = clamp(value)
  return at * at * (3 - 2 * at)
}
const mixed = (from: number, to: number, amount: number) =>
  from + (to - from) * amount

const scatter = (index: number, reach: number): Point => {
  const angle = hash(index, 1) * Math.PI * 2
  const distance = reach * (0.35 + 0.65 * Math.sqrt(hash(index, 2)))
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * ASPECT,
  }
}

const shaped = (point: Point, index: number, time: number, hitS: number) => {
  const pulse = 1 + 0.12 * Math.exp(-(time - hitS) * 9)
  const wobble = 0.0035
  return {
    x: CENTER.x + (point.x - 0.5) * pulse + Math.sin(time * 9 + index) * wobble,
    y:
      CENTER.y +
      (point.y - 0.5) * pulse +
      Math.cos(time * 8 + index * 1.7) * wobble * ASPECT,
  }
}

const morph = (from: Point, to: Point, index: number, progress: number) => {
  const amount = glide(progress)
  const burst = scatter(index, 0.34)
  const lift = Math.sin(Math.PI * clamp(progress)) ** 1.2
  return {
    x: mixed(from.x, to.x, amount) + burst.x * lift,
    y: mixed(from.y, to.y, amount) + burst.y * lift,
  }
}

const sparkAt = (index: number, time: number): Point => {
  const delay = hash(index, 3) * 0.1
  if (time < 2.62) {
    const step = Math.min(2, Math.floor(time + 0.14))
    const to = shaped(digits[step]![index]!, index, time, step)
    const from =
      step === 0
        ? { x: hash(index, 4), y: 1.15 + hash(index, 5) * 0.2 }
        : shaped(digits[step - 1]![index]!, index, time, step - 1)
    return morph(from, to, index, (time + 0.14 - step - delay) / 0.3)
  }
  if (time < MIDNIGHT) {
    const from = shaped(digits[2]![index]!, index, time, 2)
    const pull = clamp((time - 2.62 - delay * 0.6) / 0.28) ** 2.4
    const turn = pull * 2.4
    const dx = (from.x - CENTER.x) * (1 - pull)
    const dy = ((from.y - CENTER.y) * (1 - pull)) / ASPECT
    return {
      x: CENTER.x + dx * Math.cos(turn) - dy * Math.sin(turn),
      y: CENTER.y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * ASPECT,
    }
  }
  const blast = scatter(index, 0.85)
  const open = settle((time - MIDNIGHT) / 0.6)
  const out = {
    x: CENTER.x + blast.x * open,
    y: CENTER.y + blast.y * open + 0.05 * clamp(time - MIDNIGHT) ** 2,
  }
  const to = shaped(year[index]!, index, time, WRITTEN)
  const amount = glide((time - 3.42 - delay * 2) / 0.55)
  return { x: mixed(out.x, to.x, amount), y: mixed(out.y, to.y, amount) }
}

const canvas = createCanvas(width, height)

const drawSparks = (time: number) => {
  const gathered = time > 2.62 && time < MIDNIGHT
  const fade = gathered ? 1 - 0.55 * clamp((time - 2.75) / 0.2) : 1
  for (let index = 0; index < SPARKS; index++) {
    const twinkle =
      0.35 + 1.15 * hash(index, 100 + Math.floor(time * 14 + hash(index, 6)))
    const color = hash(index, 7) < 0.24 ? PEARL : GOLD
    const energy =
      time < MIDNIGHT ? 0.17 : mixed(0.1, 0.34, clamp((time - 3.6) / 0.5))
    const size = 0.75 + hash(index, 8) ** 5 * 1.6
    for (let step = 0; step < BLUR; step++) {
      const at = sparkAt(index, Math.max(0, time - (step / BLUR) * SHUTTER_S))
      canvas.dot(at.x, at.y, (energy * twinkle * fade * 5) / BLUR, color, size)
    }
  }
}

const drawFalling = (time: number) => {
  for (let index = 0; index < FALLING; index++) {
    const life = 0.35 + hash(index, 21) * 0.6
    const cycle = life + hash(index, 22) * 0.35
    const age = (time + hash(index, 23) * cycle) % cycle
    const born = time - age
    const quiet = born < 0.12 || (born > 2.6 && born < WRITTEN - 0.1)
    if (quiet || age > life) continue
    const from = sparkAt(index, born)
    const angle = hash(index, 24) * Math.PI * 2
    const speed = 0.05 + hash(index, 25) * 0.24
    for (let step = 0; step < 4; step++) {
      const at = Math.max(0, age - step * 0.011)
      canvas.dot(
        from.x + Math.cos(angle) * speed * at,
        from.y + (Math.sin(angle) * speed * at + 0.42 * at * at) * ASPECT * 1.4,
        0.2 * (1 - age / life) * (1 - step / 5),
        age / life < 0.35 ? GOLD : EMBER,
        0.8
      )
    }
  }
}

const drawShell = (
  shell: (typeof SHELLS)[number],
  order: number,
  time: number
) => {
  const age = time - shell.at
  if (age < 0 || age > 1.6) return
  const travel = (at: number) => 1 - Math.exp(-4.2 * at)
  for (let ray = 0; ray < shell.rays; ray++) {
    const id = order * 1000 + ray
    const angle = ((ray + hash(id, 31) * 0.8) / shell.rays) * Math.PI * 2
    const distance = shell.reach * (0.3 + 0.7 * hash(id, 33) ** 0.45)
    const life = 1 + hash(id, 34) * 0.6
    if (age > life) continue
    const left = 1 - age / life
    const flicker =
      left < 0.4 ? 0.3 + 1.6 * hash(id, 200 + Math.floor(time * 18)) : 1
    const trail = Math.min(age, 0.34)
    for (let step = 0; step < RAY_STEPS; step++) {
      const back = step / RAY_STEPS
      const at = age - back * trail
      const reach = distance * travel(at)
      canvas.dot(
        shell.x + Math.cos(angle) * reach,
        shell.y + (Math.sin(angle) * reach + 0.14 * at * at) * ASPECT,
        0.5 * left ** 0.9 * flicker * (1 - back) ** 1.3,
        back < 0.05 ? PEARL : shell.color,
        step === 0 ? 1.7 : 1.05
      )
    }
  }
}

const skyAt = (time: number) => {
  const lit = SHELLS.reduce<[number, number, number]>(
    (sum, shell) => {
      const age = time - shell.at
      const glow = age < 0 ? 0 : 0.05 * shell.reach * Math.exp(-age * 4)
      return [
        sum[0] + shell.color[0] * glow,
        sum[1] + shell.color[1] * glow,
        sum[2] + shell.color[2] * glow,
      ]
    },
    [0, 0, 0]
  )
  return (y: number): Color => {
    const haze = 0.35 + 0.65 * (1 - Math.abs(y - 0.42) * 1.5)
    return [
      0.004 + 0.012 * y + lit[0] * haze,
      0.004 + 0.004 * y + lit[1] * haze,
      0.014 + 0.022 * y + lit[2] * haze,
    ]
  }
}

const output = new URL(
  '../../apps/mobile/assets/templates/year-end-fireworks.mp4',
  import.meta.url
).pathname
const encoder = Bun.spawn(
  [
    'ffmpeg',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    '-s',
    `${width}x${height}`,
    '-r',
    `${FPS}`,
    '-i',
    '-',
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '25',
    '-maxrate',
    '5M',
    '-bufsize',
    '5M',
    '-pix_fmt',
    'yuv420p',
    '-profile:v',
    'high',
    '-level',
    '4.0',
    '-g',
    '15',
    '-bf',
    '0',
    '-threads',
    '1',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv',
    '-movflags',
    '+faststart',
    output,
  ],
  { stdin: 'pipe', stderr: 'inherit' }
)
for (let frame = 0; frame < LENGTH_S * FPS; frame++) {
  const time = (frame + 0.5) / FPS
  drawSparks(time)
  drawFalling(time)
  SHELLS.forEach((shell, order) => drawShell(shell, order, time))
  const flash = time < MIDNIGHT ? 0 : 1.1 * Math.exp(-(time - MIDNIGHT) * 13)
  encoder.stdin.write(canvas.develop(skyAt(time), flash).slice())
  await encoder.stdin.flush()
}
await encoder.stdin.end()
await encoder.exited
