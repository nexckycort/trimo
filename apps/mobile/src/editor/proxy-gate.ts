import {
  isBuildingProxies,
  type ProxyProgress,
  proxyPercent,
} from '@trimo/core'

type GateAsset = {
  id: string
  durationUs: number
  width: number
  height: number
}

const LIGHT_LONG_SIDE = 1280
const LIGHT_SHORT_SIDE = 720

export const opensAtOnce = (asset: GateAsset) =>
  asset.width > 0 &&
  asset.height > 0 &&
  Math.max(asset.width, asset.height) <= LIGHT_LONG_SIDE &&
  Math.min(asset.width, asset.height) <= LIGHT_SHORT_SIDE

export const needsDialog = (
  assets: readonly GateAsset[],
  progress: ProxyProgress,
  skipped: readonly string[]
) => {
  const ignored = skipped.length ? new Set(skipped) : null
  return assets.some(
    (asset) =>
      (progress[asset.id] ?? 1) < 1 &&
      !opensAtOnce(asset) &&
      !ignored?.has(asset.id)
  )
}

export const blockingPercent = (
  assets: readonly GateAsset[],
  progress: ProxyProgress,
  skipped: readonly string[]
) => {
  const heavy = assets.filter((asset) => !opensAtOnce(asset))
  return isBuildingProxies(heavy, progress, skipped)
    ? proxyPercent(heavy, progress)
    : null
}

export const quietPercent = (
  assets: readonly GateAsset[],
  progress: ProxyProgress,
  skipped?: readonly string[]
) =>
  (!skipped || !needsDialog(assets, progress, skipped)) &&
  isBuildingProxies(assets, progress)
    ? proxyPercent(assets, progress)
    : null

export const canPairProxy = (asset: GateAsset) =>
  asset.width > 0 &&
  asset.height > 0 &&
  !opensAtOnce(asset) &&
  Math.min(asset.width, asset.height) <= 1088

export const prioritizeBlocking = <T extends GateAsset>(videos: T[]) => {
  const firstLight = videos.findIndex(opensAtOnce)
  if (
    firstLight < 0 ||
    !videos.some((asset, index) => index > firstLight && !opensAtOnce(asset))
  )
    return videos
  return [
    ...videos.filter((asset) => !opensAtOnce(asset)),
    ...videos.filter(opensAtOnce),
  ]
}

export const takeReadyProxies = (
  finished: Map<string, string>,
  pending: ReadonlyMap<string, unknown>,
  videos: readonly GateAsset[],
  asset: GateAsset,
  early: boolean
) => {
  if (pending.size > 0) {
    if (opensAtOnce(asset)) {
      if (!early) return null
      const next =
        pending.size === 1 && videos.find((video) => pending.has(video.id))
      if (
        next &&
        opensAtOnce(next) &&
        next.durationUs > 0 &&
        next.durationUs <= 5_000_000
      )
        return null
    } else if (
      !early &&
      videos.some((video) => !opensAtOnce(video) && pending.has(video.id))
    ) {
      return null
    }
  }
  const ready = Object.fromEntries(finished)
  finished.clear()
  return ready
}
