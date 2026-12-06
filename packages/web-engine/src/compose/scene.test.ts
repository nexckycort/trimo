import { expect, test } from 'bun:test'
import { planCuts } from '../scheduling.ts'
import { createScenePlan, planOverlays, planScene } from './scene.ts'

const cut = (startUs: number, inUs: number, outUs: number) => ({
  uri: 'a.mp4',
  kind: 'video' as const,
  startUs,
  inUs,
  outUs,
  speed: 1,
})

const cuts = planCuts([
  cut(0, 0, 3_000_000),
  cut(2_000_000, 1_000_000, 4_000_000),
  cut(5_000_000, 0, 1_000_000),
])
const transitions = [
  { kind: 'wipe' as const, durationUs: 1_000_000 },
  null,
  null,
]
const overlays = planOverlays([
  { startUs: 1_000_000, inUs: 500_000, outUs: 2_500_000 },
  { startUs: 2_000_000, inUs: 0, outUs: 1_000_000 },
])

test('inside a transition the outgoing clip is drawn first with the window progress', () => {
  const plan = planScene(createScenePlan(), cuts, transitions, [], 2_250_000)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([0, 1])
  expect(plan.mainSourceUs.slice(0, plan.mainCount)).toEqual([
    2_250_000, 1_250_000,
  ])
  expect(plan.transition).toBe('wipe')
  expect(plan.progress).toBe(0.25)
})

test('outside a transition only the clip under the playhead is drawn', () => {
  const plan = planScene(createScenePlan(), cuts, transitions, [], 3_500_000)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([1])
  expect(plan.transition).toBeNull()
  planScene(plan, cuts, transitions, [], 5_000_000)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([2])
  expect(plan.transition).toBeNull()
})

test('seeking back across the transition and project end reuses the scene at exact boundaries', () => {
  const plan = planScene(createScenePlan(), cuts, transitions, [], 6_000_000)
  expect(plan.mainCount).toBe(0)
  planScene(plan, cuts, transitions, [], 5_999_999)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([2])
  expect(plan.mainSourceUs[0]).toBe(999_999)
  planScene(plan, cuts, transitions, [], 3_000_000)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([1])
  expect(plan.transition).toBeNull()
  planScene(plan, cuts, transitions, [], 2_999_999)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([0, 1])
  expect(plan.progress).toBe(0.999999)
  planScene(plan, cuts, transitions, [], 2_000_000)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([0, 1])
  expect(plan.progress).toBe(0)
  planScene(plan, cuts, transitions, [], 1_999_999)
  expect(plan.main.slice(0, plan.mainCount)).toEqual([0])
  expect(plan.transition).toBeNull()
})

test('overlays are drawn in timeline order with their own source times', () => {
  const plan = planScene(
    createScenePlan(),
    cuts,
    transitions,
    overlays,
    2_200_000
  )
  expect(plan.overlays.slice(0, plan.overlayCount)).toEqual([0, 1])
  expect(plan.overlaySourceUs.slice(0, plan.overlayCount)).toEqual([
    1_700_000, 200_000,
  ])
  planScene(plan, cuts, transitions, overlays, 3_000_000)
  expect(plan.overlayCount).toBe(0)
})

test('an overlay ends where its trimmed length does', () => {
  expect(overlays.map((overlay) => overlay.endUs)).toEqual([
    3_000_000, 3_000_000,
  ])
})
