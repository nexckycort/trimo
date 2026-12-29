export const needsMediaRefresh = (message: string) =>
  message.includes('ERROR_CODE_IO_FILE_NOT_FOUND') ||
  message.includes('Some media could not be read')

export const latestMediaCheck = () => {
  let revision = 0
  return () => {
    const current = ++revision
    return () => current === revision
  }
}

export const missingPreviewProxies = (
  assetIds: readonly string[],
  adopted: Record<string, string>,
  current: Record<string, string>,
  exists: (uri: string) => boolean
) =>
  new Set(
    assetIds.filter((id) => {
      const uri = adopted[id]
      return uri?.startsWith('file://') && current[id] === uri && !exists(uri)
    })
  )
