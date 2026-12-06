import type {
  EngineOverlay,
  EngineTransition,
  TransitionKind,
} from '@trimo/core'
import { cutIndexAt, type PlannedCut, sourceTimeAt } from '../scheduling.ts'

type Span = Pick<EngineOverlay, 'startUs' | 'inUs' | 'outUs'>

export type PlannedOverlay = Span & { endUs: number }

export const planOverlays = (overlays: readonly Span[]) =>
  overlays.map((overlay): PlannedOverlay => ({
    startUs: overlay.startUs,
    inUs: overlay.inUs,
    outUs: overlay.outUs,
    endUs: overlay.startUs + overlay.outUs - overlay.inUs,
  }))

export type ScenePlan = {
  main: number[]
  mainSourceUs: number[]
  mainCount: number
  transition: TransitionKind | null
  progress: number
  overlays: number[]
  overlaySourceUs: number[]
  overlayCount: number
}

export const createScenePlan = (): ScenePlan => ({
  main: [-1, -1],
  mainSourceUs: [0, 0],
  mainCount: 0,
  transition: null,
  progress: 0,
  overlays: [],
  overlaySourceUs: [],
  overlayCount: 0,
})

export const planScene = (
  plan: ScenePlan,
  cuts: readonly PlannedCut[],
  transitions: readonly (EngineTransition | null)[],
  overlays: readonly PlannedOverlay[],
  timeUs: number
) => {
  const index = cutIndexAt(cuts, timeUs)
  const cut = cuts[index]
  const previous = cuts[index - 1]
  const transition =
    cut && previous && timeUs < previous.endUs ? transitions[index - 1] : null
  plan.mainCount = 0
  plan.transition = null
  if (cut && previous && transition) {
    addMain(plan, index - 1, sourceTimeAt(previous, timeUs))
    plan.transition = transition.kind
    plan.progress = Math.min(
      1,
      Math.max(0, (timeUs - cut.startUs) / (previous.endUs - cut.startUs))
    )
  }
  if (cut) addMain(plan, index, sourceTimeAt(cut, timeUs))
  plan.overlayCount = 0
  for (let slot = 0; slot < overlays.length; slot++) {
    const overlay = overlays[slot]!
    if (timeUs < overlay.startUs || timeUs >= overlay.endUs) continue
    plan.overlays[plan.overlayCount] = slot
    plan.overlaySourceUs[plan.overlayCount] = overlaySourceUs(overlay, timeUs)
    plan.overlayCount++
  }
  return plan
}

export const overlaySourceUs = (overlay: PlannedOverlay, timeUs: number) =>
  Math.min(
    overlay.outUs - 1,
    overlay.inUs + Math.max(0, Math.round(timeUs - overlay.startUs))
  )

const addMain = (plan: ScenePlan, index: number, sourceUs: number) => {
  plan.main[plan.mainCount] = index
  plan.mainSourceUs[plan.mainCount] = sourceUs
  plan.mainCount++
}
