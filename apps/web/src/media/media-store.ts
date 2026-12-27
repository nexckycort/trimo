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
      requested.add(asset.id)
      const load = loadMedia(asset, !withoutProxy.has(asset.id)).catch(() => {
        requested.delete(asset.id)
        mediaStore.setState((state) => ({
          ...state,
          missing: { ...state.missing, [asset.id]: true },
        }))
      })
      mediaLoads.set(asset.id, load)
    })

const requested = new Set<string>()
const mediaLoads = new Map<string, Promise<void>>()

const loadMedia = async (asset: Asset, proxied: boolean) => {
  const wantsProxy = proxied && asset.kind === 'video'
  const [original, saved] = await Promise.all([
    readFile(asset.uri),
    wantsProxy ? readFile(proxyPath(asset.id)) : null,
  ])
  if (!original) throw new Error(`Missing media ${asset.uri}`)
  mediaStore.setState((state) => withOriginal(state, asset.id, original))
  if (!wantsProxy) return
  const proxy =
    saved && saved.size > 0 ? saved : await queueProxy(asset.id, original)
  if (proxy)
    mediaStore.setState((state) => ({
      ...state,
      proxies: { ...state.proxies, [asset.id]: proxy },
    }))
}
