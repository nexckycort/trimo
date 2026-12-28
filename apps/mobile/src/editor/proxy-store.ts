import { type Asset, isGalleryUri, type Project } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { reportAndReturn } from '@/lib/nexo'
import {
  canPairProxy,
  prioritizeBlocking,
  takeReadyProxies,
} from './proxy-gate'
import { createProxyLanes } from './proxy-lanes'
import { proxyOrder } from './proxy-order'
import { createProxyWarmup } from './proxy-warmup'

export const useProxies = create<{
  uris: Record<string, string>
  progress: Record<string, number>
  skipped: readonly string[]
}>()(() => ({ uris: {}, progress: {}, skipped: [] }))

const lanes = createProxyLanes<Asset>({
  runAlone: (task) => backgroundJobs.run('proxy', task),
  build: (asset) => TrimoEngine.createProxy(asset.uri, asset.id),
  canPair: canPairProxy,
})

export const hurryProxies = lanes.pair

const queued = new Map<string, Promise<string | null>>()
const finished = new Map<string, string>()
const sources = new Map<string, string>()

export const proxyOf = async (assetId: string) =>
  useProxies.getState().uris[assetId] ??
  finished.get(assetId) ??
  (await queued.get(assetId)) ??
  null

export const skipProxies = () =>
  useProxies.setState((state) => ({
    skipped: [...state.skipped, ...queued.keys()],
  }))

export const forgetProxies = (assetIds: ReadonlySet<string>) => {
  assetIds.forEach((id) => {
    finished.delete(id)
    sources.delete(id)
  })
  useProxies.setState((state) => ({
    uris: Object.fromEntries(
      Object.entries(state.uris).filter(([id]) => !assetIds.has(id))
    ),
  }))
}

export const ensureProxies = (project: Project) => {
  const order = proxyOrder(project)
  const state = useProxies.getState()
  const uris = { ...state.uris }
  const progress = { ...state.progress }
  let scheduled = false
  let stale = false
  prioritizeBlocking(order.videos).forEach((asset) => {
    const identity = sourceIdentity(asset)
    if (sources.get(asset.id) === identity) return
    sources.set(asset.id, identity)
    stale = stale || asset.id in uris
    delete uris[asset.id]
    delete progress[asset.id]
    finished.delete(asset.id)
    const cached = cachedProxy(asset, identity)
    if (cached) {
      queued.delete(asset.id)
      uris[asset.id] = cached
      stale = true
      return
    }
    const early = !scheduled || asset.id === order.earlyId
    scheduled = true
    progress[asset.id] = 0
    const job =
      warmup.get(asset.id) ??
      lanes
        .run(asset)
        .then((uri) => validProxy(asset, uri))
        .catch(reportAndReturn('engine-proxy', null))
    queued.set(asset.id, job)
    void job.then((uri) => {
      if (queued.get(asset.id) !== job) return
      queued.delete(asset.id)
      if (uri) finished.set(asset.id, uri)
      if (!uri) sources.delete(asset.id)
      // Publish together when possible: each change rebuilds the preview and can stall player release.
      const ready = takeReadyProxies(
        finished,
        queued,
        order.videos,
        asset,
        early
      )
      useProxies.setState((current) => ({
        ...(!uri && { skipped: [...current.skipped, asset.id] }),
        progress: queued.size > 0 ? { ...current.progress, [asset.id]: 1 } : {},
        ...(ready &&
          Object.keys(ready).length > 0 && {
            uris: { ...current.uris, ...ready },
          }),
      }))
    })
  })
  useProxies.setState(stale ? { progress, uris } : { progress })
}

const sourceIdentity = (asset: Asset) => {
  if (isGalleryUri(asset.uri))
    return JSON.stringify([asset.id, asset.uri, asset.durationUs])
  const source = new File(asset.uri)
  return JSON.stringify([
    asset.id,
    asset.uri,
    source.size,
    source.modificationTime,
    asset.durationUs,
  ])
}

const cachedProxy = (asset: Asset, identity: string) => {
  if (TrimoEngine.cachedProxy)
    return TrimoEngine.cachedProxy(asset.id, asset.durationUs, identity)
  const file = new File(Paths.document, 'proxies', `${asset.id}.mp4`)
  const stamp = new File(Paths.document, 'proxies', `${asset.id}.probe`)
  return file.exists &&
    file.size > 0 &&
    stamp.exists &&
    stamp.textSync() ===
      JSON.stringify([identity, file.size, file.modificationTime])
    ? file.uri
    : null
}

const validProxy = async (asset: Asset, uri: string) => {
  const probe = await TrimoEngine.probeVideo(uri)
  if (
    Math.abs(probe.durationUs - asset.durationUs) > 50_000 ||
    !(await TrimoEngine.proxyTimestampsMatch(asset.uri, uri))
  )
    return null
  const identity = sourceIdentity(asset)
  if (TrimoEngine.rememberValidatedProxy) {
    await TrimoEngine.rememberValidatedProxy(uri, probe.durationUs, identity)
    return uri
  }
  const file = new File(uri)
  await new File(Paths.document, 'proxies', `${asset.id}.probe`).write(
    JSON.stringify([identity, file.size, file.modificationTime])
  )
  return uri
}

const generateProxy = (asset: Asset) =>
  TrimoEngine.createProxy(asset.uri, asset.id)
    .then((uri) => validProxy(asset, uri))
    .catch(reportAndReturn('engine-proxy', null))

const warmup = createProxyWarmup(
  backgroundJobs,
  generateProxy,
  (assets) =>
    void deleteMediaFiles(assets).catch(reportAndReturn('discard-picks', null))
)

export const preparePickedVideo = (asset: Asset | undefined) =>
  TrimoEngine.cachedProxy ? warmup.start(asset) : undefined

export const discardPicks = warmup.discard

const setProgress = (assetId: string, progress: number) =>
  useProxies.setState((state) => ({
    progress: { ...state.progress, [assetId]: progress },
  }))

TrimoEngine.addListener('onProxyProgress', (event) => {
  if (queued.has(event.assetId))
    setProgress(event.assetId, Math.min(event.progress, 0.99))
})
