export const PROXY_BUDGET_BYTES = 1_000_000_000

export type StoredProxy = { name: string; bytes: number; usedAt: number }

export const proxiesToEvict = (
  proxies: readonly StoredProxy[],
  budget = PROXY_BUDGET_BYTES
) => {
  const latest = Math.max(...proxies.map((proxy) => proxy.usedAt))
  const state = {
    excess: proxies.reduce((total, proxy) => total + proxy.bytes, 0) - budget,
  }
  return proxies
    .filter((proxy) => proxy.usedAt < latest)
    .sort((a, b) => a.usedAt - b.usedAt)
    .filter((proxy) => {
      if (state.excess <= 0) return false
      state.excess -= proxy.bytes
      return true
    })
    .map((proxy) => proxy.name)
}

export const lastUsedAt = (
  assetId: string,
  projects: readonly { json: string; usedAt: number }[]
) =>
  Math.max(
    0,
    ...projects
      .filter((project) => project.json.includes(assetId))
      .map((project) => project.usedAt)
  )
