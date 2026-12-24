import type { Asset } from '@trimo/core'

let pending: { projectId: string; assets: readonly Asset[] } | null = null

export const insertWhenOpened = (
  projectId: string,
  assets: readonly Asset[]
) => {
  pending = { projectId, assets }
}

export const takeInsertion = (projectId: string) => {
  const assets = pending?.projectId === projectId ? pending.assets : []
  pending = null
  return assets
}
