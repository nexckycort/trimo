import { type Asset, isGalleryUri, type Project } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { AppState, Platform } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { proxyTargetLost, retryMedia } from '@/lib/media-retry'
import { reportAndReturn } from '@/lib/nexo'
import { notifyMissingPicker, withPickerAccess } from './picker-access'
import {
  canPairProxy,
  prioritizeBlocking,
  takeReadyProxies,
} from './proxy-gate'
import { createProxyLanes } from './proxy-lanes'
import { proxyOrder } from './proxy-order'
import {
  buildInForeground,
  decoderRevoked,
  invalidProxySamples,
  warmupFailures,
} from './proxy-recovery'
import { createProxyWarmup } from './proxy-warmup'

export const useProxies = create<{
  uris: Record<string, string>
  progress: Record<string, number>
  skipped: readonly string[]
}>()(() => ({ uris: {}, progress: {}, skipped: [] }))

const checkAccess = (uris: string[]) => TrimoEngine.unreadableMedia(uris)

const buildProxy = (asset: Asset) => {
  const build = () => TrimoEngine.createProxy(asset.uri, asset.id)
  return Platform.OS === 'ios'
    ? buildInForeground(
        AppState,
        () => withPickerAccess(asset.uri, checkAccess, build),
        asset.uri
      )
    : withPickerAccess(asset.uri, checkAccess, () =>
        retryMedia(
          () => retryMedia(build, proxyTargetLost),
          decoderRevoked,
          [750]
        )
      )
}

const lanes = createProxyLanes<Asset>({
  runAlone: (task) => backgroundJobs.run('proxy', task),
  build: buildProxy,
  canPair: canPairProxy,
})

export const hurryProxies = lanes.pair

const queued = new Map<string, Promise<string | null>>()
const finished = new Map<string, string>()
const failures = warmupFailures()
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
    failures.forget(id)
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
    const cached = cachedProxy(asset)
    if (cached) {
      queued.delete(asset.id)
      uris[asset.id] = cached
      stale = true
      return
    }
    if (failures.matches(asset.id, identity)) return
    failures.forget(asset.id)
    const early = !scheduled || asset.id === order.earlyId
    scheduled = true
    progress[asset.id] = 0
    let invalidSamples = false
    const job =
      warmup.get(asset.id) ??
      lanes
        .run(asset)
        .then((uri) => validProxy(asset, uri))
        .catch((error: unknown) => {
          invalidSamples = invalidProxySamples(error)
          if (notifyMissingPicker(error)) return null
          return reportAndReturn('engine-proxy', null)(error)
        })
    queued.set(asset.id, job)
    void job.then((uri) => {
      if (queued.get(asset.id) !== job) return
      queued.delete(asset.id)
      if (uri) finished.set(asset.id, uri)
      if (!uri && !invalidSamples && !failures.matches(asset.id, identity))
        sources.delete(asset.id)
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

const cachedProxy = (asset: Asset) => {
  if (TrimoEngine.cachedProxy)
    return TrimoEngine.cachedProxy(asset.id, asset.durationUs)
  const file = new File(Paths.document, 'proxies', `${asset.id}.mp4`)
  return file.exists && file.size > 0 ? file.uri : null
}

const validProxy = async (asset: Asset, uri: string) => {
  const probe = await TrimoEngine.probeVideo(uri)
  return Math.abs(probe.durationUs - asset.durationUs) <= 50_000 ? uri : null
}

const generateProxy = async (asset: Asset) => {
  try {
    const identity = sourceIdentity(asset)
    if (failures.matches(asset.id, identity)) return null
    try {
      return await validProxy(asset, await buildProxy(asset))
    } catch (error) {
      failures.remember(asset.id, identity, error)
      throw error
    }
  } catch (error) {
    if (notifyMissingPicker(error)) return null
    return reportAndReturn('engine-proxy', null)(error)
  }
}

const warmup = createProxyWarmup(backgroundJobs, generateProxy, (assets) => {
  assets.forEach((asset) => failures.forget(asset.id))
  void deleteMediaFiles(assets).catch(reportAndReturn('discard-picks', null))
})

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
