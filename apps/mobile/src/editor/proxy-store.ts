import type { Asset } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'

export const useProxies = create<{ uris: Record<string, string> }>()(() => ({
  uris: {},
}))

const queued = new Set<string>()

export const ensureProxies = (assets: Iterable<Asset>) => {
  const state = useProxies.getState()
  const pending = [...assets].filter(
    (asset) =>
      asset.kind === 'video' &&
      !(asset.id in state.uris) &&
      !queued.has(asset.id)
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
      queued.add(asset.id)
      void backgroundJobs
        .run('proxy', () => TrimoEngine.createProxy(asset.uri, asset.id))
        .catch(() => null)
        .then((uri) => {
          queued.delete(asset.id)
          if (uri)
            useProxies.setState((current) => ({
              uris: { ...current.uris, [asset.id]: uri },
            }))
        })
    })
}
