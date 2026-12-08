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
import { Directory, File, Paths } from 'expo-file-system'
import { makeMutable } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { useProxies } from '../proxy-store'

export const useStabilization = create<StabilizationState>()(() => ({
  uris: {},
  unavailable: [],
}))

export const motionProgress = makeMutable<Readonly<Record<string, number>>>({})

export const motionAnalysisAvailable =
  typeof TrimoEngine.analyzeMotion === 'function'

const preparing = new Set<string>()
const tracks = new Map<string, ReturnType<typeof loadTrack>>()
const analysis: { wanted: ReadonlySet<string>; running: string | null } = {
  wanted: new Set(),
  running: null,
}

export const ensureStabilization = (project: Project) => {
  const targets = stabilizationTargets(project)
  analysis.wanted = new Set(targets.map((target) => target.asset.id))
  if (analysis.running && !analysis.wanted.has(analysis.running))
    void TrimoEngine.cancelMotionAnalysis?.()
  const state = useStabilization.getState()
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
            useStabilization.setState((current) => ({
              uris: { ...current.uris, [target.key]: uri },
            }))
            return
          }
          if (!analysis.wanted.has(target.asset.id)) return
          useStabilization.setState((current) => ({
            unavailable: [...current.unavailable, target.asset.id],
          }))
        })
    })
}

export const retryStabilization = (assetId: string) =>
  useStabilization.setState((state) =>
    state.unavailable.includes(assetId)
      ? { unavailable: state.unavailable.filter((id) => id !== assetId) }
      : state
  )

const prepare = async (target: StabilizationTarget) => {
  const file = new File(cacheDir(), `${target.key}.json`)
  if (file.exists && file.size > 0) return file.uri
  const track = await trackOf(target.asset)
  if (!track) return null
  const temp = new File(cacheDir(), `${target.key}.json.tmp`)
  await temp.write(encodeStabilization(stabilizationOf(track, target.strength)))
  await temp.move(file, { overwrite: true })
  return file.uri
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
  const file = new File(cacheDir(), `${motionTrackKey(asset.id)}.json`)
  const saved =
    file.exists && file.size > 0 ? decodeMotionTrack(await file.text()) : null
  if (saved || !motionAnalysisAvailable) return saved
  await backgroundJobs.run('user', async () => {
    if (!analysis.wanted.has(asset.id)) return
    analysis.running = asset.id
    await TrimoEngine.analyzeMotion?.(
      useProxies.getState().uris[asset.id] ?? asset.uri,
      motionTrackKey(asset.id),
      file.uri
    ).finally(() => {
      analysis.running = null
      motionProgress.set(
        Object.fromEntries(
          Object.entries(motionProgress.get()).filter(([id]) => id !== asset.id)
        )
      )
    })
  })
  return file.exists ? decodeMotionTrack(await file.text()) : null
}

const cacheDir = () => {
  const dir = new Directory(Paths.document, 'proxies')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  return dir
}

if (motionAnalysisAvailable)
  TrimoEngine.addListener('onMotionProgress', (event) => {
    if (analysis.running && event.key === motionTrackKey(analysis.running))
      motionProgress.set({
        ...motionProgress.get(),
        [analysis.running]: event.progress,
      })
  })
