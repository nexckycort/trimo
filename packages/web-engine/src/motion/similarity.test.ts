import { describe, expect, test } from 'bun:test'
import {
  createMotionEstimator,
  instantiateMotionModule,
  motionModuleUrl,
  type Similarity,
} from './estimate.ts'

const estimator = createMotionEstimator(
  await instantiateMotionModule(await Bun.file(motionModuleUrl).arrayBuffer()),
  320,
  180
)

const COUNT = 60

const pairs = (
  truth: Similarity,
  wrong: (index: number) => boolean = () => false,
  noise = 0,
  scatter = 0
) => {
  const from = new Float32Array(COUNT * 2)
  const to = new Float32Array(COUNT * 2)
  Array.from({ length: COUNT }).forEach((_, index) => {
    const x = ((index * 37) % 140) - 70
    const y = ((index * 53) % 80) - 40
    const jitter = noise * Math.sin(index * 12.9898)
    from[2 * index] = x
    from[2 * index + 1] = y
    to[2 * index] = wrong(index)
      ? x + 25 + scatter * ((index * 7) % 11)
      : truth.a * x - truth.b * y + truth.tx + jitter
    to[2 * index + 1] = wrong(index)
      ? y - 18 - scatter * ((index * 5) % 13)
      : truth.b * x + truth.a * y + truth.ty - jitter
  })
  return { from, to }
}

const fit = (
  points: ReturnType<typeof pairs>,
  prior: Similarity | null = null,
  weights = new Float32Array(COUNT).fill(1)
) => {
  const result = estimator.fit(points.from, points.to, weights, prior)
  return result.share > 0 ? result.similarity : null
}

const SHAKE = { a: 1, b: 0, tx: 3, ty: -2 }

describe('fit', () => {
  test('recovers a rotation, a scale and a shift', () => {
    const angle = 0.04
    const truth = {
      a: 1.03 * Math.cos(angle),
      b: 1.03 * Math.sin(angle),
      tx: -4,
      ty: 2.5,
    }
    const found = fit(pairs(truth))!
    expect(found.a).toBeCloseTo(truth.a, 4)
    expect(found.b).toBeCloseTo(truth.b, 4)
    expect(found.tx).toBeCloseTo(truth.tx, 3)
    expect(found.ty).toBeCloseTo(truth.ty, 3)
  })

  test('ignores a third of the points moving on their own', () => {
    const points = pairs(SHAKE, (index) => index % 3 === 0)
    const weights = new Float32Array(COUNT).fill(1)
    expect(
      estimator.fit(points.from, points.to, weights, null).share
    ).toBeCloseTo(2 / 3, 5)
    const found = fit(points)!
    expect(found.tx).toBeCloseTo(3, 3)
    expect(found.ty).toBeCloseTo(-2, 3)
  })

  test('averages out noise below a pixel', () => {
    const found = fit(pairs(SHAKE, () => false, 0.4))!
    expect(Math.abs(found.tx - 3)).toBeLessThan(0.1)
    expect(Math.abs(found.ty + 2)).toBeLessThan(0.1)
  })

  test('fails when most points disagree', () => {
    expect(fit(pairs(SHAKE, (index) => index % 4 !== 0, 0, 3))).toBeNull()
  })

  test('keeps the previous motion when a rival explains barely more', () => {
    const points = pairs(SHAKE, (index) => index < 28)
    expect(fit(points, { a: 1, b: 0, tx: 25, ty: -18 })?.tx).toBeCloseTo(25, 3)
    expect(fit(points)?.tx).toBeCloseTo(3, 3)
  })

  test('drops the previous motion when a rival clearly explains more', () => {
    const found = fit(
      pairs(SHAKE, (index) => index < 10),
      {
        a: 1,
        b: 0,
        tx: 25,
        ty: -18,
      }
    )!
    expect(found.tx).toBeCloseTo(3, 3)
  })

  test('points with more weight win a split vote', () => {
    const points = pairs(SHAKE, (index) => index % 2 === 0)
    const weights = new Float32Array(COUNT).map((_, index) =>
      index % 2 === 0 ? 1 : 2
    )
    expect(fit(points, null, weights)?.tx).toBeCloseTo(3, 3)
  })
})
