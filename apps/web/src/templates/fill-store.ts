import { createStore } from '@tanstack/react-store'
import { type Asset, droppedPicks, type Picks } from '@trimo/core'
import { pickFiles, storeMedia } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'

const EMPTY = { templateId: '', picks: [] as Picks }

export const fillStore = createStore<{ templateId: string; picks: Picks }>(
  EMPTY
)

export const pickVisualMedia = async (multiple: boolean) =>
  storeMedia(await pickFiles({ multiple, accept: 'video/*,image/*' }))

export const pickForTemplate = async (templateId: string, count: number) => {
  const assets = await pickVisualMedia(count > 1)
  discardPicks()
  fillStore.setState(() => ({ templateId, picks: assets.slice(0, count) }))
  void removeAssets(assets.slice(count))
}

export const openFill = (templateId: string) => {
  if (fillStore.state.templateId !== templateId) discardPicks()
  fillStore.setState((state) => ({ ...state, templateId }))
}

export const replacePicks = (next: Picks) => {
  const previous = fillStore.state.picks
  fillStore.setState((state) => ({ ...state, picks: next }))
  void removeAssets(droppedPicks(previous, next))
}

export const discardPicks = () => {
  const previous = fillStore.state.picks
  fillStore.setState(() => EMPTY)
  void removeAssets(droppedPicks(previous, []))
}

export const keepPicks = () => fillStore.setState(() => EMPTY)

const removeAssets = (assets: readonly Asset[]) =>
  Promise.all(assets.map((asset) => removeFile(asset.uri)))
