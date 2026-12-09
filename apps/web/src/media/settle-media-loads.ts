export const settleMediaLoads = (
  assetIds: readonly string[],
  loads: ReadonlyMap<string, Promise<void>>
) =>
  Promise.all(
    assetIds.map((assetId) => loads.get(assetId) ?? Promise.resolve())
  )
