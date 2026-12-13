import { MIN_MOTION_CONFIDENCE, type MotionTrack } from './motion-track.ts'
import {
  type Stabilization,
  STABILIZATION_VERSION,
  requiredZoom,
} from './stabilization.ts'
import { clamp } from './timeline.ts'

const MIN_SMOOTHING_US = 150_000
const MAX_SMOOTHING_US = 1_000_000
const FAST_SMOOTHING_SHARE = 0.15
const VELOCITY_SPAN_US = 250_000
const MIN_CROP = 0.04
const MAX_CROP = 0.15
const MAX_STEP_SHIFT = 0.25
const MAX_STEP_TURN = 0.35
const MAX_STEP_LOG_SCALE = 0.25
const SPIKE_MIN = 0.03
const SPIKE_RATIO = 6
const SPIKE_FLOOR = 0.002
const MAX_GAP_US = 500_000
const FAST_SHIFT_PER_S = 0.25
const FAST_TURN_PER_S = 0.25
const FAST_LOG_SCALE_PER_S = 0.25
const OUTLIER_SHARE = 0.02
const ZOOM_BIN = 1e-4
const FIT_STEPS = 12
const EVEN_SPACING = 0.01
const WINDOW_SHARES = [0.5, 0.25, FAST_SMOOTHING_SHARE]

export const smoothingUs = (strength: number) =>
  Math.round(
    MIN_SMOOTHING_US +
      clamp(strength, 0, 1) * (MAX_SMOOTHING_US - MIN_SMOOTHING_US)
  )

export const maxStabilizationZoom = (strength: number) =>
  1 + MIN_CROP + clamp(strength, 0, 1) * (MAX_CROP - MIN_CROP)

export const stabilizationOf = (
  track: MotionTrack,
  strength: number
): Stabilization => {
  const steps = stabilizationSteps(track, strength)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

export function* stabilizationSteps(
  track: MotionTrack,
  strength: number
): Generator<undefined, Stabilization, undefined> {
  const count = track.timesUs.length
  const slowUs = smoothingUs(strength)
  const shots = shotStarts(track)
  const steps = heldSteps(track, shots)
  yield
  const residuals = function* (share: number) {
    const residual = (channel: Float64Array, fastPerS: number) =>
      residualOf(
        channel,
        track.timesUs,
        shots,
        slowUs * share,
        slowUs * FAST_SMOOTHING_SHARE,
        fastPerS
      )
    return {
      tx: yield* residual(steps.dx, FAST_SHIFT_PER_S),
      ty: yield* residual(steps.dy, FAST_SHIFT_PER_S),
      rotation: yield* residual(steps.rotation, FAST_TURN_PER_S),
      logScale: yield* residual(steps.logScale, FAST_LOG_SCALE_PER_S),
    }
  }
  const aspect = track.width / track.height
  const zoomsOf = (path: Residuals) =>
    Float64Array.from(path.tx, (_, index) => zoomIn(path, index, 1, aspect))
  const span = count > 1 ? track.timesUs[count - 1]! - track.timesUs[0]! : 0
  const gainRadius = clamp(
    Math.round((slowUs * (count - 1)) / Math.max(span, 1)),
    1,
    Math.max(count - 1, 1)
  )
  const smoothest = yield* residuals(1)
  const target = zoomTarget(zoomsOf(smoothest), maxStabilizationZoom(strength))
  yield
  const ladder = [smoothest]
  for (const share of WINDOW_SHARES) {
    if (zoomsOf(ladder.at(-1)!).every((zoom) => zoom <= target)) break
    yield
    ladder.push(yield* residuals(share))
  }
  yield
  const levels =
    ladder.length === 1 ? null : levelsOf(ladder, target, aspect, gainRadius)
  yield
  const free = levels ? blended(ladder, levels) : smoothest
  yield
  const needed = zoomsOf(free)
  const fits = new Float64Array(count)
  for (let index = 0; index < count; index++)
    fits[index] =
      needed[index]! <= target
        ? 1
        : fit((gain) => zoomIn(free, index, gain, aspect), target)
  const gains = fits.every((gain) => gain === 1)
    ? fits
    : heldBox(slidingMin(fits, gainRadius), gainRadius)
  yield
  const file = {
    tx: [] as number[],
    ty: [] as number[],
    rotation: [] as number[],
    scale: [] as number[],
  }
  const magnified = gains.reduce(
    (largest, gain, index) =>
      Math.max(largest, zoomIn(free, index, gain, aspect)),
    1
  )
  let zoom = 1
  for (let index = 0; index < count; index++) {
    const gain = gains[index]!
    const tx = round(free.tx[index]! * gain * magnified, 1e5)
    const ty = round(free.ty[index]! * gain * magnified, 1e5)
    const rotation = round(free.rotation[index]! * gain, 1e6)
    const scale = round(Math.exp(free.logScale[index]! * gain), 1e5)
    file.tx.push(tx)
    file.ty.push(ty)
    file.rotation.push(rotation)
    file.scale.push(scale)
    zoom = Math.max(zoom, requiredZoom({ tx, ty, rotation, scale }, aspect))
  }
  return {
    version: STABILIZATION_VERSION,
    zoom: Math.ceil(zoom * 1e4) / 1e4,
    timesUs: track.timesUs,
    ...file,
  }
}

type Residuals = {
  tx: Float64Array
  ty: Float64Array
  rotation: Float64Array
  logScale: Float64Array
}

const zoomIn = (path: Residuals, index: number, gain: number, aspect: number) =>
  zoomFor(
    path.tx[index]! * gain,
    path.ty[index]! * gain,
    path.rotation[index]! * gain,
    Math.exp(path.logScale[index]! * gain),
    aspect
  )

export const zoomFor = (
  tx: number,
  ty: number,
  rotation: number,
  scale: number,
  aspect: number
) => {
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const across = Math.abs(cos) + Math.abs(sin) / aspect
  const along = Math.abs(cos) + Math.abs(sin) * aspect
  const horizontal = scale - Math.abs(cos * tx + (sin * ty) / aspect) * 2
  const vertical = scale - Math.abs(cos * ty - sin * tx * aspect) * 2
  if (horizontal <= 0 || vertical <= 0) return Infinity
  return Math.max(across / horizontal, along / vertical)
}

const levelsOf = (
  ladder: readonly Residuals[],
  target: number,
  aspect: number,
  radius: number
) => {
  const count = ladder[0]!.tx.length
  const levels = new Float64Array(count)
  for (let index = 0; index < count; index++) {
    const rung = ladder.findIndex(
      (path) => zoomIn(path, index, 1, aspect) <= target
    )
    if (rung === 0) continue
    const tight = rung < 0 ? ladder.length : rung
    const from = ladder[tight - 1]!
    const to = ladder[tight]
    const zoomAt = (keep: number) =>
      zoomFor(
        mix(from.tx[index]!, to?.tx[index] ?? 0, keep),
        mix(from.ty[index]!, to?.ty[index] ?? 0, keep),
        mix(from.rotation[index]!, to?.rotation[index] ?? 0, keep),
        Math.exp(mix(from.logScale[index]!, to?.logScale[index] ?? 0, keep)),
        aspect
      )
    levels[index] = -(tight - fit(zoomAt, target))
  }
  const held = heldBox(heldBox(slidingMin(levels, radius), radius), radius)
  return held.map((level) => -level)
}

const mix = (from: number, to: number, keep: number) => to + (from - to) * keep

const blended = (ladder: readonly Residuals[], levels: Float64Array) => {
  const channel = (name: keyof Residuals) =>
    Float64Array.from(levels, (level, index) => {
      const rung = Math.min(Math.floor(level), ladder.length - 1)
      return mix(
        ladder[rung]![name][index]!,
        ladder[rung + 1]?.[name][index] ?? 0,
        1 - (level - rung)
      )
    })
  return {
    tx: channel('tx'),
    ty: channel('ty'),
    rotation: channel('rotation'),
    logScale: channel('logScale'),
  }
}

const shotStarts = (track: MotionTrack) => {
  const count = track.timesUs.length
  const valid = (index: number) =>
    track.confidence[index]! >= MIN_MOTION_CONFIDENCE
  const size = (index: number) =>
    index < 1 || index >= count || !valid(index)
      ? 0
      : Math.max(
          Math.abs(track.dx[index]!),
          Math.abs(track.dy[index]!),
          Math.abs(track.rotation[index]!),
          Math.abs(Math.log(track.scale[index]!))
        )
  const jumps = (index: number) =>
    valid(index) &&
    (Math.abs(track.dx[index]!) > MAX_STEP_SHIFT ||
      Math.abs(track.dy[index]!) > MAX_STEP_SHIFT ||
      Math.abs(track.rotation[index]!) > MAX_STEP_TURN ||
      Math.abs(Math.log(track.scale[index]!)) > MAX_STEP_LOG_SCALE ||
      (size(index) > SPIKE_MIN &&
        size(index) >
          SPIKE_RATIO *
            Math.max(SPIKE_FLOOR, size(index - 1), size(index + 1))))
  const cutAt = (index: number) =>
    track.cut[index]! &&
    (valid(index) ||
      (valid(index - 1) && index + 1 < count && valid(index + 1)))
  const starts: number[] = [0]
  let lastValidUs = track.timesUs[0] ?? 0
  for (let index = 1; index < count; index++) {
    const cut = cutAt(index)
    if (!cut && !valid(index)) continue
    if (cut || jumps(index) || track.timesUs[index]! - lastValidUs > MAX_GAP_US)
      starts.push(index)
    lastValidUs = track.timesUs[index]!
  }
  return starts
}

const heldSteps = (track: MotionTrack, shots: readonly number[]) => {
  const count = track.timesUs.length
  const steps = {
    dx: new Float64Array(count),
    dy: new Float64Array(count),
    rotation: new Float64Array(count),
    logScale: new Float64Array(count),
  }
  const starts = new Set(shots)
  for (let index = 1; index < count; index++) {
    if (starts.has(index)) continue
    const from = track.confidence[index]! >= MIN_MOTION_CONFIDENCE ? index : -1
    if (from < 0) {
      steps.dx[index] = steps.dx[index - 1]!
      steps.dy[index] = steps.dy[index - 1]!
      steps.rotation[index] = steps.rotation[index - 1]!
      steps.logScale[index] = steps.logScale[index - 1]!
      continue
    }
    steps.dx[index] = track.dx[from]!
    steps.dy[index] = track.dy[from]!
    steps.rotation[index] = track.rotation[from]!
    steps.logScale[index] = Math.log(track.scale[from]!)
  }
  return steps
}

function* residualOf(
  steps: Float64Array,
  timesUs: readonly number[],
  shots: readonly number[],
  slowUs: number,
  fastUs: number,
  fastPerS: number
): Generator<undefined, Float64Array, undefined> {
  const residual = new Float64Array(timesUs.length)
  for (let shot = 0; shot < shots.length; shot++) {
    const start = shots[shot]!
    const end = shots[shot + 1] ?? timesUs.length
    const count = end - start
    if (count < 2) continue
    const path = new Float64Array(count)
    const times = new Float64Array(count)
    for (let index = 1; index < count; index++) {
      path[index] = path[index - 1]! + steps[start + index]!
      times[index] = timesUs[start + index]! - timesUs[start]!
    }
    const reach = clamp(
      Math.round((VELOCITY_SPAN_US * (count - 1)) / times[count - 1]!),
      1,
      count - 1
    )
    const wanted = new Float64Array(count)
    for (let index = 0; index < count; index++) {
      const low = Math.max(index - reach, 0)
      const high = Math.min(index + reach, count - 1)
      const elapsedUs = times[high]! - times[low]!
      const speed = (Math.abs(path[high]! - path[low]!) * 1e6) / elapsedUs
      const windowUs =
        slowUs + (fastUs - slowUs) * Math.min(1, speed / fastPerS)
      wanted[index] = (windowUs * (high - low)) / elapsedUs
    }
    yield
    const radii = heldBox(slidingMin(wanted, reach), reach)
    for (let index = 0; index < count; index++)
      radii[index] = clamp(Math.round(radii[index]!), 1, count - 1)
    const smoothed = function* (values: Float64Array) {
      const once = mirroredBox(values, radii)
      yield
      const twice = mirroredBox(once, radii)
      yield
      return mirroredBox(twice, radii)
    }
    const smooth = yield* smoothed(path)
    yield
    const centers = evenlySpaced(times) ? times : yield* smoothed(times)
    for (let index = 0; index < count; index++) {
      const low = Math.max(index - 1, 0)
      const high = Math.min(index + 1, count - 1)
      const spanUs = centers[high]! - centers[low]!
      const slope = spanUs > 0 ? (smooth[high]! - smooth[low]!) / spanUs : 0
      residual[start + index] =
        smooth[index]! +
        slope * (times[index]! - centers[index]!) -
        path[index]!
    }
    yield
  }
  return residual
}

const evenlySpaced = (times: Float64Array) => {
  const interval = times[times.length - 1]! / (times.length - 1)
  for (let index = 1; index < times.length; index++)
    if (
      Math.abs(times[index]! - times[index - 1]! - interval) >
      interval * EVEN_SPACING
    )
      return false
  return true
}

const mirroredBox = (values: Float64Array, radii: Float64Array) => {
  const count = values.length
  const last = count - 1
  let reach = 0
  for (let index = 0; index < count; index++)
    reach = Math.max(reach, radii[index]!)
  const sums = new Float64Array(count + 2 * reach + 1)
  for (let index = 1; index < sums.length; index++) {
    const at = index - 1 - reach
    const value =
      at < 0
        ? 2 * values[0]! - values[-at]!
        : at > last
          ? 2 * values[last]! - values[2 * last - at]!
          : values[at]!
    sums[index] = sums[index - 1]! + value
  }
  const result = new Float64Array(count)
  for (let index = 0; index < count; index++) {
    const radius = radii[index]!
    result[index] =
      (sums[index + reach + radius + 1]! - sums[index + reach - radius]!) /
      (2 * radius + 1)
  }
  return result
}

const heldBox = (values: Float64Array, radius: number) => {
  const count = values.length
  const sums = new Float64Array(count + 2 * radius + 1)
  for (let index = 1; index < sums.length; index++)
    sums[index] =
      sums[index - 1]! + values[clamp(index - 1 - radius, 0, count - 1)]!
  const result = new Float64Array(count)
  for (let index = 0; index < count; index++)
    result[index] =
      (sums[index + 2 * radius + 1]! - sums[index]!) / (2 * radius + 1)
  return result
}

const slidingMin = (values: Float64Array, radius: number) => {
  const count = values.length
  const queue = new Int32Array(count)
  const result = new Float64Array(count)
  let head = 0
  let tail = 0
  for (let index = -radius; index < count; index++) {
    const entering = index + radius
    if (entering < count) {
      while (tail > head && values[queue[tail - 1]!]! >= values[entering]!)
        tail -= 1
      queue[tail] = entering
      tail += 1
    }
    if (index < 0) continue
    while (queue[head]! < index - radius) head += 1
    result[index] = values[queue[head]!]!
  }
  return result
}

const zoomTarget = (needed: Float64Array, maxZoom: number) => {
  const allowed = Math.floor(needed.length * OUTLIER_SHARE)
  if (allowed === 0)
    return Math.min(
      maxZoom,
      needed.reduce((largest, zoom) => Math.max(largest, zoom), 1)
    )
  const bins = Math.ceil((maxZoom - 1) / ZOOM_BIN)
  const counts = new Int32Array(bins + 1)
  for (let index = 0; index < needed.length; index++) {
    const bin = Math.min(Math.floor((needed[index]! - 1) / ZOOM_BIN), bins)
    counts[bin] = counts[bin]! + 1
  }
  let bin = bins
  let above = 0
  while (bin >= 0 && above + counts[bin]! <= allowed) {
    above += counts[bin]!
    bin -= 1
  }
  return Math.min(maxZoom, 1 + (bin + 1) * ZOOM_BIN)
}

const fit = (zoomAt: (gain: number) => number, maxZoom: number) =>
  Array.from({ length: FIT_STEPS }).reduce<{ low: number; high: number }>(
    (range) => {
      const middle = (range.low + range.high) / 2
      return zoomAt(middle) <= maxZoom
        ? { low: middle, high: range.high }
        : { low: range.low, high: middle }
    },
    { low: 0, high: 1 }
  ).low

const round = (value: number, precision: number) =>
  Math.round(value * precision) / precision + 0
