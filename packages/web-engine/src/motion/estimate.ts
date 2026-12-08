import { fitSimilarity, type Similarity } from './similarity.ts'

const LEVELS = 4
const RADIUS = 4
const SIDE = 2 * RADIUS + 1
const PADDED = SIDE + 2
const ITERATIONS = 12
const CONVERGED = 1e-4
const CELL = 12
const MAX_FEATURES = 96
const CORNER_REACH = 2
const QUALITY = 0.03
const MIN_TEXTURE = 4
const MAX_ROUND_TRIP_PX = 0.5
const MIN_SURVIVAL = 0.2
const MIN_CUT_FEATURES = 16
const BORDER_SHARE = 1 / 6
const BORDER_WEIGHT = 2

type Level = { width: number; height: number; image: Float32Array }

type Window = {
  template: Float32Array
  gx: Float32Array
  gy: Float32Array
  patch: Float32Array
  x: number
  y: number
}

export type Motion = { dx: number; dy: number; rotation: number; scale: number }

export type Estimate = Motion & { confidence: number; cut: boolean }

export const IDENTITY_MOTION: Motion = { dx: 0, dy: 0, rotation: 0, scale: 1 }

export const createMotionEstimator = (width: number, height: number) => {
  const levels = Math.max(
    1,
    Math.min(
      LEVELS,
      Math.floor(Math.log2(Math.min(width, height) / PADDED)) + 1
    )
  )
  let earlier = createPyramid(width, height, levels)
  let latest = createPyramid(width, height, levels)
  let primed = false
  const cornerLevel = Math.min(1, levels - 1)
  const corners = earlier[cornerLevel]!
  const cornerScale = 2 ** cornerLevel
  const cell = CELL / cornerScale
  const capacity =
    Math.max(1, Math.floor(corners.width / cell)) *
    Math.max(1, Math.floor(corners.height / cell))
  const from = new Float32Array(capacity * 2)
  const to = new Float32Array(capacity * 2)
  const scores = new Float32Array(capacity)
  const weights = new Float32Array(capacity)
  const ranked = new Float32Array(capacity)
  const texture = createTexture(corners.width, corners.height)
  const window: Window = {
    template: new Float32Array(SIDE * SIDE),
    gx: new Float32Array(SIDE * SIDE),
    gy: new Float32Array(SIDE * SIDE),
    patch: new Float32Array(PADDED * PADDED),
    x: 0,
    y: 0,
  }
  const similarity: Similarity = { a: 1, b: 0, tx: 0, ty: 0 }
  const prior: Similarity = { a: 1, b: 0, tx: 0, ty: 0 }
  const borderX = BORDER_SHARE * width
  const borderY = BORDER_SHARE * height

  const track = (a: Level[], b: Level[], x: number, y: number) => {
    let dx = 0
    let dy = 0
    for (let level = a.length - 1; level >= 0; level--) {
      const scale = 2 ** level
      if (
        !trackLevel(
          a[level]!,
          b[level]!,
          (x + 0.5) / scale - 0.5,
          (y + 0.5) / scale - 0.5,
          2 * dx,
          2 * dy,
          window
        )
      )
        return false
      dx = window.x
      dy = window.y
    }
    window.x = x + dx
    window.y = y + dy
    return (
      window.x >= 0 &&
      window.x <= width - 1 &&
      window.y >= 0 &&
      window.y <= height - 1
    )
  }

  return {
    next(writeLuma: (luma: Float32Array, width: number) => void): Estimate {
      const spare = earlier
      earlier = latest
      latest = spare
      writeLuma(latest[0]!.image, width)
      fillPyramid(latest)
      if (!primed) {
        primed = true
        return { ...IDENTITY_MOTION, confidence: 1, cut: false }
      }
      const candidates = pickFeatures(
        earlier[cornerLevel]!,
        cell,
        texture,
        from,
        scores,
        ranked
      )
      const cx = (width - 1) / 2
      const cy = (height - 1) / 2
      let count = 0
      for (let index = 0; index < candidates; index++) {
        const x = (from[2 * index]! + 0.5) * cornerScale - 0.5
        const y = (from[2 * index + 1]! + 0.5) * cornerScale - 0.5
        if (!track(earlier, latest, x, y)) continue
        const tx = window.x
        const ty = window.y
        if (!track(latest, earlier, tx, ty)) continue
        if ((window.x - x) ** 2 + (window.y - y) ** 2 > MAX_ROUND_TRIP_PX ** 2)
          continue
        from[2 * count] = x - cx
        from[2 * count + 1] = y - cy
        to[2 * count] = tx - cx
        to[2 * count + 1] = ty - cy
        weights[count] =
          x < borderX ||
          y < borderY ||
          x > width - 1 - borderX ||
          y > height - 1 - borderY
            ? BORDER_WEIGHT
            : 1
        count++
      }
      const survival = candidates === 0 ? 0 : count / candidates
      const share =
        survival < MIN_SURVIVAL
          ? 0
          : fitSimilarity(from, to, weights, count, prior, similarity)
      if (share === 0)
        return {
          ...IDENTITY_MOTION,
          confidence: 0,
          cut: candidates >= MIN_CUT_FEATURES && survival < MIN_SURVIVAL,
        }
      prior.a = similarity.a
      prior.b = similarity.b
      prior.tx = similarity.tx
      prior.ty = similarity.ty
      return {
        dx: similarity.tx / width,
        dy: similarity.ty / height,
        rotation: Math.atan2(similarity.b, similarity.a),
        scale: Math.hypot(similarity.a, similarity.b),
        confidence: 0.5 + 0.5 * Math.min(share, survival),
        cut: false,
      }
    },
  }
}

const createPyramid = (width: number, height: number, levels: number) =>
  Array.from({ length: levels }, (_, level): Level => {
    const w = Math.max(1, Math.floor(width / 2 ** level))
    const h = Math.max(1, Math.floor(height / 2 ** level))
    return { width: w, height: h, image: new Float32Array(w * h) }
  })

export const rgbaLuma = (rgba: Uint8ClampedArray) => (luma: Float32Array) => {
  for (let index = 0; index < luma.length; index++)
    luma[index] =
      0.299 * rgba[4 * index]! +
      0.587 * rgba[4 * index + 1]! +
      0.114 * rgba[4 * index + 2]!
}

export const planeLuma =
  (plane: Uint8Array, offset: number, stride: number, factor: number) =>
  (luma: Float32Array, width: number) => {
    const share = 1 / (factor * factor)
    for (let index = 0; index < luma.length; index++) {
      const top = offset + Math.floor(index / width) * factor * stride
      const left = (index % width) * factor
      let sum = 0
      for (let j = 0; j < factor; j++)
        for (let i = 0; i < factor; i++)
          sum += plane[top + j * stride + left + i]!
      luma[index] = sum * share
    }
  }

const fillPyramid = (pyramid: Level[]) => {
  for (let level = 1; level < pyramid.length; level++) {
    const source = pyramid[level - 1]!
    const target = pyramid[level]!
    const w = source.width
    for (let y = 0; y < target.height; y++)
      for (let x = 0; x < target.width; x++) {
        const at = 2 * y * w + 2 * x
        target.image[y * target.width + x] =
          0.25 *
          (source.image[at]! +
            source.image[at + 1]! +
            source.image[at + w]! +
            source.image[at + w + 1]!)
      }
  }
}

const createTexture = (width: number, height: number) => ({
  xx: new Float64Array((width + 1) * (height + 1)),
  yy: new Float64Array((width + 1) * (height + 1)),
  xy: new Float64Array((width + 1) * (height + 1)),
})

const pickFeatures = (
  level: Level,
  cell: number,
  texture: ReturnType<typeof createTexture>,
  points: Float32Array,
  scores: Float32Array,
  ranked: Float32Array
) => {
  const w = level.width
  const h = level.height
  const image = level.image
  const stride = w + 1
  for (let y = 0; y < h; y++) {
    const up = Math.max(0, y - 1) * w
    const down = Math.min(h - 1, y + 1) * w
    for (let x = 0; x < w; x++) {
      const gx =
        (image[y * w + Math.min(w - 1, x + 1)]! -
          image[y * w + Math.max(0, x - 1)]!) /
        2
      const gy = (image[down + x]! - image[up + x]!) / 2
      const at = (y + 1) * stride + x + 1
      texture.xx[at] =
        gx * gx +
        texture.xx[at - 1]! +
        texture.xx[at - stride]! -
        texture.xx[at - stride - 1]!
      texture.yy[at] =
        gy * gy +
        texture.yy[at - 1]! +
        texture.yy[at - stride]! -
        texture.yy[at - stride - 1]!
      texture.xy[at] =
        gx * gy +
        texture.xy[at - 1]! +
        texture.xy[at - stride]! -
        texture.xy[at - stride - 1]!
    }
  }
  const reach = CORNER_REACH
  const area = (2 * reach + 1) ** 2
  const sum = (table: Float64Array, x: number, y: number) =>
    table[(y + reach + 1) * stride + x + reach + 1]! -
    table[(y - reach) * stride + x + reach + 1]! -
    table[(y + reach + 1) * stride + x - reach]! +
    table[(y - reach) * stride + x - reach]!
  const margin = reach + 1
  const cellsX = Math.max(1, Math.floor(w / cell))
  const cellsY = Math.max(1, Math.floor(h / cell))
  let best = 0
  let count = 0
  for (let cy = 0; cy < cellsY; cy++)
    for (let cx = 0; cx < cellsX; cx++) {
      let score = 0
      let pickX = 0
      let pickY = 0
      const endY = Math.min(h - margin, (cy + 1) * cell)
      const endX = Math.min(w - margin, (cx + 1) * cell)
      for (let y = Math.max(margin, cy * cell); y < endY; y++)
        for (let x = Math.max(margin, cx * cell); x < endX; x++) {
          const xx = sum(texture.xx, x, y) / area
          const yy = sum(texture.yy, x, y) / area
          const xy = sum(texture.xy, x, y) / area
          const eigen =
            (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy)
          if (eigen <= score) continue
          score = eigen
          pickX = x
          pickY = y
        }
      if (score < MIN_TEXTURE) continue
      points[2 * count] = pickX
      points[2 * count + 1] = pickY
      scores[count] = score
      best = Math.max(best, score)
      count++
    }
  ranked.set(scores.subarray(0, count))
  const strongest = ranked.subarray(0, count).sort().reverse()
  const floor = Math.max(
    QUALITY * best,
    strongest[Math.min(count, MAX_FEATURES) - 1] ?? 0
  )
  let kept = 0
  for (let index = 0; index < count && kept < MAX_FEATURES; index++) {
    if (scores[index]! < floor) continue
    points[2 * kept] = points[2 * index]!
    points[2 * kept + 1] = points[2 * index + 1]!
    kept++
  }
  return kept
}

const readPatch = (
  level: Level,
  x: number,
  y: number,
  reach: number,
  out: Float32Array
) => {
  const w = level.width
  const h = level.height
  const image = level.image
  const side = 2 * reach + 1
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const w00 = (1 - fx) * (1 - fy)
  const w10 = fx * (1 - fy)
  const w01 = (1 - fx) * fy
  const w11 = fx * fy
  const inside =
    x0 - reach >= 0 &&
    y0 - reach >= 0 &&
    x0 + reach + 1 < w &&
    y0 + reach + 1 < h
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const px = x0 + i - reach
      const py = y0 + j - reach
      if (inside) {
        const at = py * w + px
        out[j * side + i] =
          w00 * image[at]! +
          w10 * image[at + 1]! +
          w01 * image[at + w]! +
          w11 * image[at + w + 1]!
        continue
      }
      const left = Math.min(w - 1, Math.max(0, px))
      const right = Math.min(w - 1, Math.max(0, px + 1))
      const top = Math.min(h - 1, Math.max(0, py)) * w
      const bottom = Math.min(h - 1, Math.max(0, py + 1)) * w
      out[j * side + i] =
        w00 * image[top + left]! +
        w10 * image[top + right]! +
        w01 * image[bottom + left]! +
        w11 * image[bottom + right]!
    }
}

const trackLevel = (
  a: Level,
  b: Level,
  x: number,
  y: number,
  startX: number,
  startY: number,
  window: Window
) => {
  readPatch(a, x, y, RADIUS + 1, window.patch)
  let templateSum = 0
  let gxx = 0
  let gyy = 0
  let gxy = 0
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      const at = (j + 1) * PADDED + i + 1
      const gx = (window.patch[at + 1]! - window.patch[at - 1]!) / 2
      const gy = (window.patch[at + PADDED]! - window.patch[at - PADDED]!) / 2
      window.template[j * SIDE + i] = window.patch[at]!
      templateSum += window.patch[at]!
      window.gx[j * SIDE + i] = gx
      window.gy[j * SIDE + i] = gy
      gxx += gx * gx
      gyy += gy * gy
      gxy += gx * gy
    }
  const determinant = gxx * gyy - gxy * gxy
  if (gxx + gyy === 0 || determinant < 1e-6 * (gxx + gyy) ** 2) return false
  const templateMean = templateSum / (SIDE * SIDE)
  let templateSpread = 0
  for (let at = 0; at < SIDE * SIDE; at++) {
    const centered = window.template[at]! - templateMean
    window.template[at] = centered
    templateSpread += centered * centered
  }
  let dx = startX
  let dy = startY
  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    readPatch(b, x + dx, y + dy, RADIUS, window.patch)
    let patchSum = 0
    let patchSquares = 0
    for (let at = 0; at < SIDE * SIDE; at++) {
      patchSum += window.patch[at]!
      patchSquares += window.patch[at]! ** 2
    }
    const patchMean = patchSum / (SIDE * SIDE)
    const patchSpread = patchSquares - patchSum * patchMean
    if (patchSpread <= 0) return false
    const gain = Math.sqrt(templateSpread / patchSpread)
    let bx = 0
    let by = 0
    for (let at = 0; at < SIDE * SIDE; at++) {
      const error =
        window.template[at]! - (window.patch[at]! - patchMean) * gain
      bx += error * window.gx[at]!
      by += error * window.gy[at]!
    }
    const stepX = (gyy * bx - gxy * by) / determinant
    const stepY = (gxx * by - gxy * bx) / determinant
    dx += stepX
    dy += stepY
    if (
      !Number.isFinite(dx) ||
      !Number.isFinite(dy) ||
      x + dx < -RADIUS ||
      y + dy < -RADIUS ||
      x + dx > a.width - 1 + RADIUS ||
      y + dy > a.height - 1 + RADIUS
    )
      return false
    if (stepX * stepX + stepY * stepY < CONVERGED) break
  }
  window.x = dx
  window.y = dy
  return true
}
