import { createStore } from '@tanstack/react-store'
import type { Asset } from '@trimo/core'
import { proxyPath } from '@/projects/project-storage'
import { readFile } from '@/storage/opfs'
import { type MediaFiles, withOriginal } from './preview-sources'
import { queueProxy } from './proxy-queue'
import { settleMediaLoads } from './settle-media-loads'

export const mediaStore = createStore<MediaFiles>({
  originals: {},
  proxies: {},
  missing: {},
})

export const mediaSettled = (assetIds: readonly string[]): Promise<unknown> =>
  settleMediaLoads(assetIds, mediaLoads)

export const ensureMedia = (
  assets: Iterable<Asset>,
  withoutProxy: ReadonlySet<string>
) =>
  [...assets]
    .filter((asset) => !requested.has(asset.id))
    .forEach((asset) => {
      requested.set(asset.id, asset)
      const load = loadMedia(asset, !withoutProxy.has(asset.id)).catch(() => {
        if (requested.get(asset.id) !== asset) return
        requested.delete(asset.id)
        mediaStore.setState((state) => ({
          ...state,
          missing: { ...state.missing, [asset.id]: true },
        }))
      })
      mediaLoads.set(asset.id, load)
    })

export const forgetMedia = (ids: readonly string[]) => {
  if (!ids.length) return
  mediaStore.setState((state) => {
    const originals = { ...state.originals }
    const proxies = { ...state.proxies }
    const missing = { ...state.missing }
    for (const id of ids) {
      requested.delete(id)
      mediaLoads.delete(id)
      delete originals[id]
      delete proxies[id]
      delete missing[id]
    }
    return { originals, proxies, missing }
  })
}

const requested = new Map<string, Asset>()
const mediaLoads = new Map<string, Promise<void>>()

const loadMedia = async (asset: Asset, proxied: boolean) => {
  const wantsProxy = proxied && asset.kind === 'video'
  const [original, saved] = await Promise.all([
    readFile(asset.uri),
    wantsProxy ? readFile(proxyPath(asset.id)) : null,
  ])
  if (requested.get(asset.id) !== asset) return
  if (!original) throw new Error(`Missing media ${asset.uri}`)
  mediaStore.setState((state) => withOriginal(state, asset.id, original))
  if (!wantsProxy) return
  const proxy =
    saved && saved.size > 0 ? saved : await queueProxy(asset.id, original)
  if (proxy && requested.get(asset.id) === asset)
    mediaStore.setState((state) => ({
      ...state,
      proxies: { ...state.proxies, [asset.id]: proxy },
    }))
}
