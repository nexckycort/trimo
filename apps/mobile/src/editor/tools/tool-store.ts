import type { CropRatio } from '@trimo/core'
import { create } from 'zustand'
import { currentSelection, useEditor } from '../editor-store'
import type { SocialLayout } from '../social/social-layouts'
import type { MenuScope, ToolScope, ToolState } from './types'

type ToolUiState = {
  panelId: string | null
  menu: MenuScope | null
  controlsHeight: number
  crop: { clipId: string | null; ratio: CropRatio }
  socialLayout: SocialLayout | null
  voiceOverOpen: boolean
  openPanel: (toolId: string) => void
  closePanel: () => void
  openMenu: (menu: MenuScope) => void
  closeMenu: () => void
  setControlsHeight: (height: number) => void
}

export const useToolStore = create<ToolUiState>()((set) => ({
  panelId: null,
  menu: null,
  controlsHeight: 0,
  crop: { clipId: null, ratio: 'free' },
  socialLayout: null,
  voiceOverOpen: false,
  openPanel: (panelId) => set({ panelId }),
  closePanel: () => set({ panelId: null }),
  openMenu: (menu) => set({ menu, panelId: null }),
  closeMenu: () => set({ menu: null, panelId: null }),
  setControlsHeight: (controlsHeight) => set({ controlsHeight }),
}))

type EditorSnapshot = ReturnType<typeof useEditor.getState>

export const toolStateOf = (state: EditorSnapshot): ToolState => {
  const project = state.history.present
  const selection = currentSelection(state)
  const cached = toolStates.get(project)
  if (cached?.selection === selection) return cached
  const toolState = { project, selection }
  toolStates.set(project, toolState)
  return toolState
}

const toolStates = new WeakMap<ToolState['project'], ToolState>()

export const getToolState = () => toolStateOf(useEditor.getState())

export const useBarScope = (): ToolScope => {
  const selectionScope = useEditor(
    (state) => currentSelection(state)?.scope ?? null
  )
  const menu = useToolStore((state) => state.menu)
  return selectionScope ?? menu ?? 'root'
}

useEditor.subscribe((state, previous) => {
  if (currentSelection(state)?.scope !== currentSelection(previous)?.scope)
    useToolStore.getState().closePanel()
})
