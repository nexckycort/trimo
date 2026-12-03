import { create } from 'zustand'
import { currentSelection, useEditor } from '../editor-store'
import type { MenuScope, ToolScope, ToolState } from './types'

type ToolUiState = {
  panelId: string | null
  menu: MenuScope | null
  openPanel: (toolId: string) => void
  closePanel: () => void
  openMenu: (menu: MenuScope) => void
  closeMenu: () => void
}

export const useToolStore = create<ToolUiState>()((set) => ({
  panelId: null,
  menu: null,
  openPanel: (panelId) => set({ panelId }),
  closePanel: () => set({ panelId: null }),
  openMenu: (menu) => set({ menu, panelId: null }),
  closeMenu: () => set({ menu: null, panelId: null }),
}))

type EditorSnapshot = ReturnType<typeof useEditor.getState>

export const toolStateOf = (state: EditorSnapshot): ToolState => ({
  project: state.history.present,
  selection: currentSelection(state),
})

export const getToolState = () => toolStateOf(useEditor.getState())

export const useBarScope = (): ToolScope => {
  const selectionScope = useEditor(
    (state) => currentSelection(state)?.scope ?? null
  )
  const menu = useToolStore((state) => state.menu)
  return selectionScope ?? menu ?? 'root'
}

export const resetToolUi = () =>
  useToolStore.setState({ panelId: null, menu: null })

useEditor.subscribe((state, previous) => {
  if (currentSelection(state)?.scope !== currentSelection(previous)?.scope)
    useToolStore.getState().closePanel()
})
