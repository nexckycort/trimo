import { createStore } from '@tanstack/react-store'
import {
  type Asset,
  decodeMotionTrack,
  encodeStabilization,
  motionTrackKey,
  type Project,
  type StabilizationState,
  type StabilizationTarget,
  stabilizationOf,
  stabilizationTargets,
} from '@trimo/core'
import { mediaStore } from '@/media/media-store'
import { PROXIES_DIR } from '@/projects/project-storage'
import { fileExists, readFile, readText, writeText } from '@/storage/opfs'
import { motionAnalyzer } from './motion-analyzer'

export const stabilizationStore = createStore<StabilizationState>({
  uris: {},
  unavailable: [],
})

export const motionProgress = createStore<Readonly<Record<string, number>>>({})

const preparing = new Set<string>()
const tracks = new Map<string, ReturnType<typeof loadTrack>>()
const analyses = new Map<string, AbortController>()
const wanted = { assetIds: new Set<string>() }

export const ensureStabilization = (project: Project) => {
  const targets = stabilizationTargets(project)
  wanted.assetIds = new Set(targets.map((target) => target.asset.id))
  analyses.forEach((controller, assetId) => {
    if (!wanted.assetIds.has(assetId)) controller.abort()
  })
  const state = stabilizationStore.state
  const unavailable = new Set(state.unavailable)
  targets
    .filter(
      (target) =>
        !(target.key in state.uris) &&
        !preparing.has(target.key) &&
        !unavailable.has(target.asset.id)
    )
    .forEach((target) => {
      preparing.add(target.key)
      void prepare(target)
        .catch(() => null)
        .then((uri) => {
          preparing.delete(target.key)
          if (uri) {
            stabilizationStore.setState((current) => ({
              ...current,
              uris: { ...current.uris, [target.key]: uri },
            }))
            return
          }
          if (!wanted.assetIds.has(target.asset.id)) return
          stabilizationStore.setState((current) => ({
            ...current,
            unavailable: [...current.unavailable, target.asset.id],
          }))
        })
    })
}

export const retryStabilization = (assetId: string) =>
  stabilizationStore.setState((state) =>
    state.unavailable.includes(assetId)
      ? {
          ...state,
          unavailable: state.unavailable.filter((id) => id !== assetId),
        }
      : state
  )

export const cancelMotionAnalyses = () => {
  wanted.assetIds = new Set()
  analyses.forEach((controller) => controller.abort())
}

const prepare = async (target: StabilizationTarget) => {
  const path = `${PROXIES_DIR}/${target.key}.json`
  if (await fileExists(path)) return path
  const track = await trackOf(target.asset)
  if (!track) return null
  await writeText(
    path,
    encodeStabilization(stabilizationOf(track, target.strength))
  )
  return path
}

const trackOf = (asset: Asset) => {
  const loading = tracks.get(asset.id) ?? loadTrack(asset)
  tracks.set(asset.id, loading)
  void loading.then(
    () => tracks.delete(asset.id),
    () => tracks.delete(asset.id)
  )
  return loading
}

const loadTrack = async (asset: Asset) => {
  const path = `${PROXIES_DIR}/${motionTrackKey(asset.id)}.json`
  const saved = decodeMotionTrack((await readText(path)) ?? '')
  if (saved || !motionAnalyzer) return saved
  const source =
    mediaStore.state.proxies[asset.id] ??
    mediaStore.state.originals[asset.id] ??
    (await readFile(asset.uri))
  if (!source) return null
  const controller = new AbortController()
  analyses.set(asset.id, controller)
  await motionAnalyzer({
    assetId: asset.id,
    source,
    signal: controller.signal,
    onProgress: (progress) =>
      motionProgress.setState((state) => ({ ...state, [asset.id]: progress })),
  }).finally(() => {
    analyses.delete(asset.id)
    motionProgress.setState((state) =>
      Object.fromEntries(
        Object.entries(state).filter(([id]) => id !== asset.id)
      )
    )
  })
  return decodeMotionTrack((await readText(path)) ?? '')
}
