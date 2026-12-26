import type { Asset } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { reportAndReturn } from '@/lib/nexo'
import { createProxyLanes } from './proxy-lanes'

export const useProxies = create<{
  uris: Record<string, string>
  progress: Record<string, number>
  skipped: readonly string[]
}>()(() => ({ uris: {}, progress: {}, skipped: [] }))

const FULL_HD = 1088

const lanes = createProxyLanes<Asset>({
  runAlone: (task) => backgroundJobs.run('proxy', task),
  build: (asset) => TrimoEngine.createProxy(asset.uri, asset.id),
  canPair: (asset) => Math.min(asset.width, asset.height) <= FULL_HD,
})

export const hurryProxies = lanes.pair

const queued = new Map<string, Promise<string | null>>()
const finished = new Map<string, string>()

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
  assetIds.forEach((id) => finished.delete(id))
  useProxies.setState((state) => ({
    uris: Object.fromEntries(
      Object.entries(state.uris).filter(([id]) => !assetIds.has(id))
    ),
  }))
}

export const ensureProxies = (assets: Iterable<Asset>) => {
  const state = useProxies.getState()
  const pending = [...assets].filter(
    (asset) =>
      asset.kind === 'video' &&
      !(asset.id in state.uris) &&
      !queued.has(asset.id) &&
      !finished.has(asset.id)
  )
  const ready = Object.fromEntries(
    pending.flatMap((asset) => {
      const file = new File(Paths.document, 'proxies', `${asset.id}.mp4`)
      return file.exists && file.size > 0 ? [[asset.id, file.uri]] : []
    })
  )
  if (Object.keys(ready).length > 0)
    useProxies.setState({ uris: { ...state.uris, ...ready } })
  const missing = pending.filter((asset) => !(asset.id in ready))
  if (missing.length === 0) return
  useProxies.setState((current) => ({
    progress: {
      ...current.progress,
      ...Object.fromEntries(missing.map((asset) => [asset.id, 0])),
    },
  }))
  missing.forEach((asset) => {
    const job = lanes.run(asset).catch(reportAndReturn('engine-proxy', null))
    queued.set(asset.id, job)
    void job.then((uri) => {
      queued.delete(asset.id)
      if (uri) finished.set(asset.id, uri)
      if (!uri)
        useProxies.setState((current) => ({
          skipped: [...current.skipped, asset.id],
        }))
      if (queued.size > 0) return setProgress(asset.id, 1)
      // Published together: each change rebuilds the preview, and one made as the next proxy starts stalls the player's release.
      const uris = Object.fromEntries(finished)
      finished.clear()
      useProxies.setState((current) => ({
        progress: {},
        ...(Object.keys(uris).length > 0 && {
          uris: { ...current.uris, ...uris },
        }),
      }))
    })
  })
}

const setProgress = (assetId: string, progress: number) =>
  useProxies.setState((state) => ({
    progress: { ...state.progress, [assetId]: progress },
  }))

TrimoEngine.addListener('onProxyProgress', (event) => {
  if (queued.has(event.assetId))
    setProgress(event.assetId, Math.min(event.progress, 0.99))
})
