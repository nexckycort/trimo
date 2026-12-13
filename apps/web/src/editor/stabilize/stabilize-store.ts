import { createStore } from '@tanstack/react-store'
import {
  type Asset,
  decodeMotionTrack,
  decodeStabilization,
  encodeStabilization,
  type MotionTrack,
  motionTrackKey,
  type Project,
  type Stabilization,
  type StabilizationState,
  type StabilizationTarget,
  stabilizationFileName,
  stabilizationSteps,
  stabilizationTargets,
} from '@trimo/core'
import { mediaStore } from '@/media/media-store'
import { pendingProxy } from '@/media/proxy-queue'
import { PROXIES_DIR } from '@/projects/project-storage'
import {
  fileExists,
  readFile,
  readText,
  removeFile,
  writeText,
} from '@/storage/opfs'
import { motionAnalyzer, motionEstimator } from './motion-analyzer'

export const stabilizationStore = createStore<StabilizationState>({
  uris: {},
  unavailable: [],
  unanalyzed: [],
  analyzed: [],
})

export const motionProgress = createStore<Readonly<Record<string, number>>>({})

type TrackResult = MotionTrack | 'missing' | 'cancelled'

type Outcome = { uri: string } | 'missing' | 'cancelled' | 'failed'

const session = {
  project: null as Project | null,
  wanted: new Set<string>() as ReadonlySet<string>,
  requested: new Set<string>(),
}
const preparing = new Set<string>()
const tracks = new Map<string, MotionTrack>()
const loading = new Map<string, Promise<TrackResult>>()
const analyses = new Map<string, AbortController>()

export const ensureStabilization = (project: Project) => {
  session.project = project
  const targets = stabilizationTargets(project)
  session.wanted = new Set(targets.map((target) => target.asset.id))
  analyses.forEach((controller, assetId) => {
    if (!session.wanted.has(assetId)) controller.abort()
  })
  ;[...tracks.keys()]
    .filter((assetId) => !session.wanted.has(assetId))
    .forEach((assetId) => tracks.delete(assetId))
  const state = stabilizationStore.state
  const unavailable = new Set(state.unavailable)
  const unanalyzed = new Set(state.unanalyzed)
  targets
    .filter(
      (target) =>
        !(target.key in state.uris) &&
        !preparing.has(target.key) &&
        !unavailable.has(target.asset.id) &&
        !(
          unanalyzed.has(target.asset.id) &&
          !session.requested.has(target.asset.id)
        )
    )
    .forEach((target) => {
      preparing.add(target.key)
      void prepare(target).then(
        (outcome) => settle(target, outcome),
        () => settle(target, 'failed')
      )
    })
}

export const analyzeStabilization = (assetId: string) => {
  session.requested.add(assetId)
  stabilizationStore.setState((state) => ({
    ...state,
    unavailable: without(state.unavailable, assetId),
    unanalyzed: without(state.unanalyzed, assetId),
  }))
  if (session.project) ensureStabilization(session.project)
}

export const cancelMotionAnalyses = () => {
  session.project = null
  session.wanted = new Set()
  session.requested.clear()
  tracks.clear()
  analyses.forEach((controller) => controller.abort())
}

const settle = (target: StabilizationTarget, outcome: Outcome) => {
  preparing.delete(target.key)
  const assetId = target.asset.id
  if (typeof outcome === 'object') {
    stabilizationStore.setState((state) => ({
      ...state,
      uris: { ...state.uris, [target.key]: outcome.uri },
      unanalyzed: without(state.unanalyzed, assetId),
    }))
    return
  }
  if (!session.wanted.has(assetId) || !session.project) return
  if (
    outcome === 'cancelled' ||
    (outcome === 'missing' && motionAnalyzer && session.requested.has(assetId))
  ) {
    ensureStabilization(session.project)
    return
  }
  stabilizationStore.setState((state) =>
    outcome === 'missing'
      ? {
          ...state,
          unanalyzed: [...without(state.unanalyzed, assetId), assetId],
          analyzed: without(state.analyzed, assetId),
        }
      : {
          ...state,
          unavailable: [...without(state.unavailable, assetId), assetId],
        }
  )
}

const prepare = async (target: StabilizationTarget): Promise<Outcome> => {
  const path = `${PROXIES_DIR}/${stabilizationFileName(target.key, motionEstimator)}`
  if (await fileExists(path)) {
    if (decodeStabilization((await readText(path)) ?? '')) return { uri: path }
    await removeFile(path)
  }
  const track = await trackOf(target.asset)
  if (typeof track === 'string') return track
  const stabilization = await smooth(stabilizationSteps(track, target.strength))
  await writeText(path, encodeStabilization(stabilization))
  return { uri: path }
}

const smooth = async (
  steps: Generator<undefined, Stabilization, undefined>
): Promise<Stabilization> => {
  const step = steps.next()
  if (step.done) return step.value
  await new Promise((resolve) => setTimeout(resolve, 0))
  return smooth(steps)
}

const trackOf = (asset: Asset): Promise<TrackResult> => {
  const known = tracks.get(asset.id)
  if (known) return Promise.resolve(known)
  const pending = loading.get(asset.id) ?? loadTrack(asset)
  loading.set(asset.id, pending)
  void pending.then(
    (track) => {
      loading.delete(asset.id)
      if (typeof track !== 'object') return
      stabilizationStore.setState((state) => ({
        ...state,
        analyzed: [...without(state.analyzed, asset.id), asset.id],
      }))
      if (session.wanted.has(asset.id)) tracks.set(asset.id, track)
    },
    () => loading.delete(asset.id)
  )
  return pending
}

const loadTrack = async (asset: Asset): Promise<TrackResult> => {
  const key = motionTrackKey(asset.id, motionEstimator)
  const path = `${PROXIES_DIR}/${key}.json`
  const saved = decodeMotionTrack((await readText(path)) ?? '')
  if (saved) return saved
  if (!motionAnalyzer || !session.requested.has(asset.id)) return 'missing'
  const analyzed = await analyze(asset, key)
  if (!analyzed) return 'cancelled'
  const track = decodeMotionTrack((await readText(path)) ?? '')
  if (!track) throw new Error('The motion track could not be read')
  return track
}

const analyze = async (asset: Asset, key: string) => {
  if (!motionAnalyzer || !session.wanted.has(asset.id)) return false
  const controller = new AbortController()
  analyses.set(asset.id, controller)
  const source =
    mediaStore.state.proxies[asset.id] ??
    (await pendingProxy(asset.id)) ??
    mediaStore.state.originals[asset.id] ??
    (await readFile(asset.uri))
  if (controller.signal.aborted || !session.wanted.has(asset.id)) {
    analyses.delete(asset.id)
    return false
  }
  if (!source) {
    analyses.delete(asset.id)
    throw new Error('The video could not be read')
  }
  return motionAnalyzer({
    key,
    source,
    signal: controller.signal,
    onProgress: (progress) =>
      motionProgress.setState((state) => ({ ...state, [asset.id]: progress })),
  })
    .then(
      () => true,
      (error: unknown) => {
        if (controller.signal.aborted) return false
        throw error
      }
    )
    .finally(() => {
      analyses.delete(asset.id)
      motionProgress.setState((state) =>
        Object.fromEntries(
          Object.entries(state).filter(([id]) => id !== asset.id)
        )
      )
    })
}

const without = (ids: readonly string[], id: string) =>
  ids.includes(id) ? ids.filter((candidate) => candidate !== id) : ids

document.addEventListener('visibilitychange', () => {
  const unavailable = stabilizationStore.state.unavailable
  if (
    document.visibilityState !== 'visible' ||
    !session.project ||
    !unavailable.some((id) => session.wanted.has(id))
  )
    return
  stabilizationStore.setState((state) => ({
    ...state,
    unavailable: state.unavailable.filter((id) => !session.wanted.has(id)),
  }))
  ensureStabilization(session.project)
})
