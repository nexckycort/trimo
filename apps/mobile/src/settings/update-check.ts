type Result = { isRollBackToEmbedded: boolean }

type Updates = {
  checkForUpdateAsync: () => Promise<Result & { isAvailable: boolean }>
  fetchUpdateAsync: () => Promise<Result & { isNew: boolean }>
}

export const checkForUpdates = async (
  updates: Updates,
  onDownload: () => void
) => {
  const check = await updates.checkForUpdateAsync()
  if (!check.isAvailable && !check.isRollBackToEmbedded) return 'current'
  onDownload()
  const result = await updates.fetchUpdateAsync()
  return result.isNew || result.isRollBackToEmbedded ? 'pending' : 'current'
}
