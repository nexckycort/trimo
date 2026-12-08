import {
  type Asset,
  decodeMotionTrack,
  encodeStabilization,
  type MotionTrack,
  motionTrackKey,
  type Project,
  type Stabilization,
  type StabilizationState,
  type StabilizationTarget,
  stabilizationSteps,
  stabilizationTargets,
} from '@trimo/core'
import { CodedError } from 'expo'
import { Directory, File, Paths } from 'expo-file-system'
import { AppState } from 'react-native'
import { makeMutable } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { useProxies } from '../proxy-store'
import { MOTION_ESTIMATOR } from './motion-estimator'

export const useStabilization = create<StabilizationState>()(() => ({
  uris: {},
  unavailable: [],
  unanalyzed: [],
}))

export const motionProgress = makeMutable<Readonly<Record<string, number>>>({})

export const motionAnalysisAvailable =
  typeof TrimoEngine.analyzeMotion === 'function'

const MOTION_CANCELLED = 'ERR_MOTION_CANCELLED'

type TrackResult = MotionTrack | 'missing' | 'cancelled'

type Outcome = { uri: string } | 'missing' | 'cancelled' | 'failed'

const session = {
  project: null as Project | null,
  wanted: new Set<string>() as ReadonlySet<string>,
  requested: new Set<string>(),
  running: null as string | null,
}
const preparing = new Set<string>()
const tracks = new Map<string, MotionTrack>()
const loading = new Map<string, Promise<TrackResult>>()

export const ensureStabilization = (project: Project) => {
  session.project = project
  const targets = stabilizationTargets(project)
  session.wanted = new Set(targets.map((target) => target.asset.id))
  if (session.running && !session.wanted.has(session.running))
    void TrimoEngine.cancelMotionAnalysis?.(
      motionTrackKey(session.running, MOTION_ESTIMATOR)
    )
  ;[...tracks.keys()]
    .filter((assetId) => !session.wanted.has(assetId))
    .forEach((assetId) => tracks.delete(assetId))
  const state = useStabilization.getState()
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
  useStabilization.setState((state) => ({
    unavailable: without(state.unavailable, assetId),
    unanalyzed: without(state.unanalyzed, assetId),
  }))
  if (session.project) ensureStabilization(session.project)
}

export const cancelMotionAnalyses = () => {
  if (session.running)
    void TrimoEngine.cancelMotionAnalysis?.(
      motionTrackKey(session.running, MOTION_ESTIMATOR)
    )
  session.project = null
  session.wanted = new Set()
  session.requested.clear()
  tracks.clear()
}

const settle = (target: StabilizationTarget, outcome: Outcome) => {
  preparing.delete(target.key)
  const assetId = target.asset.id
  if (typeof outcome === 'object') {
    useStabilization.setState((state) => ({
      uris: { ...state.uris, [target.key]: outcome.uri },
      unanalyzed: without(state.unanalyzed, assetId),
    }))
    return
  }
  if (!session.wanted.has(assetId) || !session.project) return
  if (
    outcome === 'cancelled' ||
    (outcome === 'missing' &&
      motionAnalysisAvailable &&
      session.requested.has(assetId))
  ) {
    ensureStabilization(session.project)
    return
  }
  useStabilization.setState((state) =>
    outcome === 'missing'
      ? { unanalyzed: [...without(state.unanalyzed, assetId), assetId] }
      : { unavailable: [...without(state.unavailable, assetId), assetId] }
  )
}

const prepare = async (target: StabilizationTarget): Promise<Outcome> => {
  const file = new File(cacheDir(), `${target.key}.json`)
  if (file.exists && file.size > 0) return { uri: file.uri }
  const track = await trackOf(target.asset)
  if (typeof track === 'string') return track
  const stabilization = await smooth(stabilizationSteps(track, target.strength))
  const temp = new File(cacheDir(), `${target.key}.json.tmp`)
  await temp.write(encodeStabilization(stabilization))
  await temp.move(file, { overwrite: true })
  return { uri: file.uri }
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
      if (typeof track === 'object' && session.wanted.has(asset.id))
        tracks.set(asset.id, track)
    },
    () => loading.delete(asset.id)
  )
  return pending
}

const loadTrack = async (asset: Asset): Promise<TrackResult> => {
  const file = new File(
    cacheDir(),
    `${motionTrackKey(asset.id, MOTION_ESTIMATOR)}.json`
  )
  const saved =
    file.exists && file.size > 0 ? decodeMotionTrack(await file.text()) : null
  if (saved) return saved
  if (!motionAnalysisAvailable || !session.requested.has(asset.id))
    return 'missing'
  const analyzed = await backgroundJobs.run('user', () => analyze(asset, file))
  if (!analyzed) return 'cancelled'
  const track = file.exists ? decodeMotionTrack(await file.text()) : null
  if (!track) throw new Error('The motion track could not be read')
  return track
}

const analyze = async (asset: Asset, file: File) => {
  if (!session.wanted.has(asset.id) || !session.requested.has(asset.id))
    return false
  session.running = asset.id
  const analysis = TrimoEngine.analyzeMotion?.(
    useProxies.getState().uris[asset.id] ?? asset.uri,
    motionTrackKey(asset.id, MOTION_ESTIMATOR),
    file.uri
  )
  if (!analysis) return false
  return analysis
    .then(
      () => true,
      (error: unknown) => {
        if (error instanceof CodedError && error.code === MOTION_CANCELLED)
          return false
        throw error
      }
    )
    .finally(() => {
      session.running = null
      motionProgress.set(
        Object.fromEntries(
          Object.entries(motionProgress.get()).filter(([id]) => id !== asset.id)
        )
      )
    })
}

const retryUnavailable = () => {
  const unavailable = useStabilization.getState().unavailable
  if (!session.project || !unavailable.some((id) => session.wanted.has(id)))
    return
  useStabilization.setState({
    unavailable: unavailable.filter((id) => !session.wanted.has(id)),
  })
  ensureStabilization(session.project)
}

const without = (ids: readonly string[], id: string) =>
  ids.includes(id) ? ids.filter((candidate) => candidate !== id) : ids

const cacheDir = () => {
  const dir = new Directory(Paths.document, 'proxies')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

if (motionAnalysisAvailable) {
  TrimoEngine.addListener('onMotionProgress', (event) => {
    if (
      session.running &&
      event.key === motionTrackKey(session.running, MOTION_ESTIMATOR)
    )
      motionProgress.set({
        ...motionProgress.get(),
        [session.running]: event.progress,
      })
  })
  AppState.addEventListener('change', (status) => {
    if (status === 'active') retryUnavailable()
  })
}
