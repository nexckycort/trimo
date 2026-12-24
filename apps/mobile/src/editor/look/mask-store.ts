import { useEditor } from '../editor-store'
import { useToolStore } from '../tools/tool-store'
import { maskOf } from './placed-mask'

export const CLIP_MASK_TOOL_ID = 'clip.mask'
export const OVERLAY_MASK_TOOL_ID = 'overlay.mask'

export const useMasking = () => {
  const panelId = useToolStore((state) => state.panelId)
  return useEditor((state) => {
    const project = state.history.present
    if (panelId === CLIP_MASK_TOOL_ID && state.selectedClipId !== null)
      return (
        maskOf(project, { kind: 'clip', id: state.selectedClipId }) !== null
      )
    if (panelId === OVERLAY_MASK_TOOL_ID && state.selectedOverlayId !== null)
      return (
        maskOf(project, { kind: 'overlay', id: state.selectedOverlayId }) !==
        null
      )
    return false
  })
}
