import type { Asset } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { reportAndReturn } from '@/lib/nexo'

export const useProxies = create<{ uris: Record<string, string> }>()(() => ({
  uris: {},
}))

const queued = new Map<string, Promise<string | null>>()
const finished = new Map<string, string>()

export const proxyOf = async (assetId: string) =>
  useProxies.getState().uris[assetId] ??
  finished.get(assetId) ??
  (await queued.get(assetId)) ??
  null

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
  pending
    .filter((asset) => !(asset.id in ready))
    .forEach((asset) => {
      const job = backgroundJobs
        .run('proxy', () => TrimoEngine.createProxy(asset.uri, asset.id))
        .catch(reportAndReturn('engine-proxy', null))
      queued.set(asset.id, job)
      void job.then((uri) => {
        queued.delete(asset.id)
        if (uri) finished.set(asset.id, uri)
        // Published together: each change rebuilds the preview, and one made as the next proxy starts stalls the player's release.
        if (queued.size > 0 || finished.size === 0) return
        const uris = Object.fromEntries(finished)
        finished.clear()
        useProxies.setState((current) => ({
          uris: { ...current.uris, ...uris },
        }))
      })
    })
}
