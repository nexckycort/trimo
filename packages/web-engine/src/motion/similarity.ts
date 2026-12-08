const ROUNDS = 64
const INLIER_PX = 1
const MIN_INLIERS = 8
const MIN_INLIER_SHARE = 0.3
const SEED = 0x9e3779b9

export type Similarity = { a: number; b: number; tx: number; ty: number }

export const fitSimilarity = (
  from: Float32Array,
  to: Float32Array,
  count: number,
  out: Similarity
) => {
  if (count < MIN_INLIERS) return false
  let state = SEED
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
  let bestInliers = 0
  let a = 1
  let b = 0
  let tx = 0
  let ty = 0
  for (let round = 0; round < ROUNDS; round++) {
    const first = Math.floor(random() * count)
    const second = (first + 1 + Math.floor(random() * (count - 1))) % count
    if (!solvePair(from, to, first, second, out)) continue
    const inliers = countInliers(from, to, count, out)
    if (inliers <= bestInliers) continue
    bestInliers = inliers
    a = out.a
    b = out.b
    tx = out.tx
    ty = out.ty
  }
  if (bestInliers < Math.max(MIN_INLIERS, MIN_INLIER_SHARE * count))
    return false
  out.a = a
  out.b = b
  out.tx = tx
  out.ty = ty
  for (let pass = 0; pass < 2; pass++)
    if (!leastSquares(from, to, count, out)) return false
  return (
    countInliers(from, to, count, out) >=
      Math.max(MIN_INLIERS, MIN_INLIER_SHARE * count) &&
    Math.hypot(out.a, out.b) > 0
  )
}

const squaredResidual = (
  from: Float32Array,
  to: Float32Array,
  index: number,
  fit: Similarity
) => {
  const x = from[2 * index]!
  const y = from[2 * index + 1]!
  return (
    (fit.a * x - fit.b * y + fit.tx - to[2 * index]!) ** 2 +
    (fit.b * x + fit.a * y + fit.ty - to[2 * index + 1]!) ** 2
  )
}

const countInliers = (
  from: Float32Array,
  to: Float32Array,
  count: number,
  fit: Similarity
) => {
  let inliers = 0
  for (let index = 0; index < count; index++)
    if (squaredResidual(from, to, index, fit) <= INLIER_PX ** 2) inliers++
  return inliers
}

const solvePair = (
  from: Float32Array,
  to: Float32Array,
  first: number,
  second: number,
  out: Similarity
) => {
  const fx = from[2 * second]! - from[2 * first]!
  const fy = from[2 * second + 1]! - from[2 * first + 1]!
  const tx = to[2 * second]! - to[2 * first]!
  const ty = to[2 * second + 1]! - to[2 * first + 1]!
  const length = fx * fx + fy * fy
  if (length < 1) return false
  out.a = (fx * tx + fy * ty) / length
  out.b = (fx * ty - fy * tx) / length
  out.tx =
    to[2 * first]! - (out.a * from[2 * first]! - out.b * from[2 * first + 1]!)
  out.ty =
    to[2 * first + 1]! -
    (out.b * from[2 * first]! + out.a * from[2 * first + 1]!)
  return true
}

const leastSquares = (
  from: Float32Array,
  to: Float32Array,
  count: number,
  fit: Similarity
) => {
  let n = 0
  let fx = 0
  let fy = 0
  let tx = 0
  let ty = 0
  for (let index = 0; index < count; index++) {
    if (squaredResidual(from, to, index, fit) > INLIER_PX ** 2) continue
    n++
    fx += from[2 * index]!
    fy += from[2 * index + 1]!
    tx += to[2 * index]!
    ty += to[2 * index + 1]!
  }
  if (n < 2) return false
  fx /= n
  fy /= n
  tx /= n
  ty /= n
  let spread = 0
  let along = 0
  let across = 0
  for (let index = 0; index < count; index++) {
    if (squaredResidual(from, to, index, fit) > INLIER_PX ** 2) continue
    const x = from[2 * index]! - fx
    const y = from[2 * index + 1]! - fy
    const u = to[2 * index]! - tx
    const v = to[2 * index + 1]! - ty
    spread += x * x + y * y
    along += x * u + y * v
    across += x * v - y * u
  }
  if (spread === 0) return false
  const a = along / spread
  const b = across / spread
  fit.a = a
  fit.b = b
  fit.tx = tx - (a * fx - b * fy)
  fit.ty = ty - (b * fx + a * fy)
  return true
}
