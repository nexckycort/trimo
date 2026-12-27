import { createStore, useSelector } from '@tanstack/react-store'
import { type CropRatio } from '@trimo/core'
import {
  currentSelection,
  editorStore,
  type EditorState,
} from '../editor-store'
import { toolStore } from '../tools/tool-store'

export const CROP_TOOL_ID = 'clip.crop'

const cropStore = createStore<{ clipId: string | null; ratio: CropRatio }>({
  clipId: null,
  ratio: 'free',
})

export const useCropRatio = (clipId: string | undefined) =>
  useSelector(cropStore, (state) =>
    state.clipId === clipId ? state.ratio : 'free'
  )

export const cropRatioOf = (clipId: string) =>
  cropStore.state.clipId === clipId ? cropStore.state.ratio : 'free'

export const setCropRatio = (clipId: string, ratio: CropRatio) =>
  cropStore.setState(() => ({ clipId, ratio }))

export const croppingClipId = (state: EditorState = editorStore.state) => {
  const selection = currentSelection(state)
  return toolStore.state.panelId === CROP_TOOL_ID && selection?.scope === 'clip'
    ? selection.id
    : null
}

export const useCroppingClipId = () => {
  const cropping = useSelector(
    toolStore,
    (state) => state.panelId === CROP_TOOL_ID
  )
  const clipId = useSelector(editorStore, (state) => {
    const selection = currentSelection(state)
    return selection?.scope === 'clip' ? selection.id : null
  })
  return cropping ? clipId : null
}
