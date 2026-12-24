import { useSelector } from '@tanstack/react-store'
import type { LookTarget } from '@trimo/core'
import {
  currentSelection,
  editorStore,
  type EditorState,
} from '../editor-store'
import { toolStore } from '../tools/tool-store'
import { maskOf } from './placed-mask'

export const CLIP_MASK_TOOL_ID = 'clip.mask'
export const OVERLAY_MASK_TOOL_ID = 'overlay.mask'

const PANELS: Partial<Record<string, LookTarget['kind']>> = {
  [CLIP_MASK_TOOL_ID]: 'clip',
  [OVERLAY_MASK_TOOL_ID]: 'overlay',
}

export const maskingTarget = (
  state: EditorState = editorStore.state,
  panelId = toolStore.state.panelId
): LookTarget | null => {
  const kind = panelId === null ? undefined : PANELS[panelId]
  const selection = currentSelection(state)
  if (!kind || selection?.scope !== kind) return null
  const target = { kind, id: selection.id }
  return maskOf(state.history.present, target) ? target : null
}

export const useMaskingId = () => {
  const panelId = useSelector(toolStore, (state) => state.panelId)
  return useSelector(
    editorStore,
    (state) => maskingTarget(state, panelId)?.id ?? null
  )
}
