import { describe, expect, test } from 'bun:test'
import {
  decodeStabilization,
  type EngineSegment,
  requiredZoom,
  STABILIZATION_VERSION,
  type Stabilization,
} from '@trimo/core'
import {
  createStabilizations,
  STABILIZE_OFFSET,
  writeStabilization,
} from './stabilization.ts'

const fromText = (read: (uri: string) => Promise<string>) => (uri: string) =>
  read(uri).then(decodeStabilization)

const file = (
  correction: { tx?: number; ty?: number; rotation?: number; scale?: number },
  zoom = 1
): Stabilization => ({
  version: STABILIZATION_VERSION,
  zoom,
  timesUs: [0],
  tx: [correction.tx ?? 0],
  ty: [correction.ty ?? 0],
  rotation: [correction.rotation ?? 0],
  scale: [correction.scale ?? 1],
})

const sourceOf = (
  stabilization: Stabilization | null,
  aspect: number,
  u: number,
  v: number
) => {
  const out = new Float32Array(32)
  writeStabilization(out, stabilization, 0, aspect, {
    tx: 0,
    ty: 0,
    rotation: 0,
    scale: 1,
  })
  const m = out.subarray(STABILIZE_OFFSET)
  return [m[0]! * u + m[1]! * v + m[2]!, m[4]! * u + m[5]! * v + m[6]!]
}

const expectPoint = (actual: number[], expected: number[]) => {
  expect(actual[0]!).toBeCloseTo(expected[0]!, 5)
  expect(actual[1]!).toBeCloseTo(expected[1]!, 5)
}

const segment = (uri: string | null): Pick<EngineSegment, 'stabilize'> => ({
  stabilize: uri ? { uri } : null,
})

describe('writeStabilization', () => {
  test('without a file the picture is the source', () => {
    expectPoint(sourceOf(null, 16 / 9, 0.2, 0.7), [0.2, 0.7])
  })

  test('a correction to the right shows the source from the left', () => {
    expectPoint(sourceOf(file({ tx: 0.05 }), 16 / 9, 0.5, 0.5), [0.45, 0.5])
    expectPoint(sourceOf(file({ ty: -0.02 }), 16 / 9, 0.5, 0.5), [0.5, 0.52])
  })

  test('the zoom shows a centered part of the source', () => {
    expectPoint(sourceOf(file({}, 1.25), 1, 0, 0), [0.1, 0.1])
    expectPoint(sourceOf(file({}, 1.25), 1, 1, 1), [0.9, 0.9])
  })

  test('a clockwise correction brings what was above to the right', () => {
    const quarter = file({ rotation: Math.PI / 2 })
    expectPoint(sourceOf(quarter, 2, 0.75, 0.5), [0.5, 0])
    expectPoint(sourceOf(quarter, 2, 0.5, 0.75), [0.625, 0.5])
  })

  test('the zoom core requires keeps every corner inside the source', () => {
    const aspect = 16 / 9
    const correction = { tx: 0.03, ty: -0.02, rotation: 0.04, scale: 0.99 }
    const stabilization = file(correction, requiredZoom(correction, aspect))
    const corners = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].map(([u, v]) => sourceOf(stabilization, aspect, u!, v!))
    corners.flat().forEach((value) => {
      expect(value).toBeGreaterThanOrEqual(-1e-6)
      expect(value).toBeLessThanOrEqual(1 + 1e-6)
    })
    expect(
      corners.some((corner) =>
        corner.some((value) => value < 1e-4 || value > 1 - 1e-4)
      )
    ).toBe(true)
  })
})

describe('createStabilizations', () => {
  test('reads each file once and wakes the renderer', async () => {
    const reads: string[] = []
    let wakes = 0
    const files = createStabilizations(
      fromText(async (uri) => {
        reads.push(uri)
        return JSON.stringify(file({ tx: 0.01 }))
      })
    )
    await files.configure(
      [segment('proxies/a.stab-60.json'), segment('proxies/a.stab-60.json')],
      () => wakes++
    )
    await files.configure([segment('proxies/a.stab-60.json')])
    expect(reads).toEqual(['proxies/a.stab-60.json'])
    expect(wakes).toBe(1)
    expect(files.get('proxies/a.stab-60.json')?.tx).toEqual([0.01])
  })

  test('a missing or invalid file plays unstabilized and is retried', async () => {
    const answers = [
      Promise.reject(new Error('NotFoundError')),
      Promise.resolve('{"version":2}'),
      Promise.resolve(JSON.stringify(file({}))),
    ]
    const files = createStabilizations(fromText(() => answers.shift()!))
    await files.configure([segment('missing')])
    expect(files.get('missing')).toBeNull()
    await files.configure([segment('missing')])
    expect(files.get('missing')).toBeNull()
    await files.configure([segment('missing')])
    expect(files.get('missing')?.zoom).toBe(1)
  })

  test('forgets files no segment uses', async () => {
    const files = createStabilizations(
      fromText(async () => JSON.stringify(file({})))
    )
    await files.configure([segment('a'), segment(null)])
    await files.configure([segment('b')])
    expect(files.get('a')).toBeUndefined()
    expect(files.get('b')).not.toBeUndefined()
  })
  test('a second configure waits for a read already in flight', async () => {
    const pending: ((text: string) => void)[] = []
    const files = createStabilizations(
      fromText(() => new Promise((resolve) => pending.push(resolve)))
    )
    const first = files.configure([segment('a')])
    const second = files.configure([segment('a')])
    expect(pending).toHaveLength(1)
    pending[0]!(JSON.stringify(file({ tx: 0.02 })))
    await second
    expect(files.get('a')?.tx).toEqual([0.02])
    await first
  })

  test('a file dropped while it was read is not kept', async () => {
    const pending: ((text: string) => void)[] = []
    const files = createStabilizations(
      fromText(() => new Promise((resolve) => pending.push(resolve)))
    )
    const first = files.configure([segment('a')])
    await files.configure([segment(null)])
    pending[0]!(JSON.stringify(file({})))
    await first
    expect(files.get('a')).toBeUndefined()
  })
})
