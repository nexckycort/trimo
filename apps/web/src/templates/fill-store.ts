import { createStore } from '@tanstack/react-store'
import { type Asset, droppedPicks, type Picks } from '@trimo/core'
import { pickFiles, storeMedia } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'

const EMPTY = { templateId: '', picks: [] as Picks }

export const fillStore = createStore<{
  templateId: string
  picks: Picks
  saving?: boolean
}>(EMPTY)

export const pickVisualMedia = async (count: number) => {
  const selection = fillStore.state
  const assets = await storeMedia(
    await pickFiles({ multiple: count > 1, accept: 'video/*,image/*' })
  )
  const keep = selection === fillStore.state ? count : 0
  void removeAssets(assets.slice(keep))
  return assets.slice(0, keep)
}

export const pickForTemplate = async (templateId: string, count: number) => {
  const assets = await pickVisualMedia(count)
  discardPicks()
  fillStore.setState(() => ({ templateId, picks: assets }))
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
  const previous = fillStore.state
  fillStore.setState(() => EMPTY)
  if (!previous.saving) void removeAssets(droppedPicks(previous.picks, []))
}

export const reservePicks = () => {
  const previous = fillStore.state
  const reserved = { ...previous, saving: true }
  fillStore.setState(() => reserved)
  return (saved: boolean) => {
    const current = fillStore.state === reserved
    if (!saved) {
      if (current) fillStore.setState(() => previous)
      if (!current) void removeAssets(droppedPicks(previous.picks, []))
    }
    return current
  }
}

const removeAssets = (assets: readonly Asset[]) =>
  Promise.all(assets.map((asset) => removeFile(asset.uri)))
