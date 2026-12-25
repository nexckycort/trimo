type ProxyAsset = { id: string; durationUs: number }

export type ProxyProgress = Readonly<Record<string, number>>

export const proxyPercent = (
  assets: readonly ProxyAsset[],
  progress: ProxyProgress
) => {
  const tracked = assets.filter((asset) => asset.id in progress)
  const totalUs = tracked.reduce((total, asset) => total + asset.durationUs, 0)
  if (totalUs === 0) return 100
  const readyUs = tracked.reduce(
    (total, asset) => total + asset.durationUs * (progress[asset.id] ?? 0),
    0
  )
  return Math.floor((100 * readyUs) / totalUs)
}

export const isBuildingProxies = (
  assets: readonly ProxyAsset[],
  progress: ProxyProgress,
  skipped: readonly string[] = []
) =>
  assets.some(
    (asset) => (progress[asset.id] ?? 1) < 1 && !skipped.includes(asset.id)
  )
