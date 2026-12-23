import type { EngineTimeline } from '@trimo/core'

export const isStoredFont = (uri: string) => /^fonts\/[^/]+$/.test(uri)

export const fontUrisOf = (timeline: Pick<EngineTimeline, 'fonts'>) =>
  new Set(Object.values(timeline.fonts))

export const readStored = async (uri: string) => {
  if (!isStoredFont(uri)) return null
  const root = await navigator.storage.getDirectory()
  const folder = await root.getDirectoryHandle('fonts')
  const handle = await folder.getFileHandle(uri.slice('fonts/'.length))
  return handle.getFile()
}
