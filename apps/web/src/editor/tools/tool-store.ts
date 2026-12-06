import { createStore, useSelector } from '@tanstack/react-store'
import {
  cancelPreview,
  currentSelection,
  edit,
  editorStore,
  type EditorState,
  select,
} from '../editor-store'
import { playheadUs, transport } from '../transport'
import { barScope } from './scope'
import type { MenuScope, ToolPressContext, ToolState } from './types'

type ToolUi = { panelId: string | null; menu: MenuScope | null }

export const toolStore = createStore<ToolUi>({ panelId: null, menu: null })

export const openPanel = (panelId: string) => {
  cancelPreview()
  toolStore.setState((state) => ({ ...state, panelId }))
}

export const closePanel = () => {
  cancelPreview()
  toolStore.setState((state) =>
    state.panelId === null ? state : { ...state, panelId: null }
  )
}

export const openMenu = (menu: MenuScope) => {
  cancelPreview()
  toolStore.setState(() => ({ menu, panelId: null }))
}

export const closeMenu = () => {
  cancelPreview()
  toolStore.setState(() => ({ menu: null, panelId: null }))
}

export const toolStateOf = (state: EditorState): ToolState => {
  const project = state.history.present
  const selection = currentSelection(state)
  const cached = toolStates.get(project)
  if (cached?.selection === selection) return cached
  const toolState = { project, selection }
  toolStates.set(project, toolState)
  return toolState
}

const toolStates = new WeakMap<ToolState['project'], ToolState>()

export const pressContext = (): ToolPressContext => ({
  ...toolStateOf(editorStore.state),
  playheadUs: playheadUs(),
  edit,
  select,
  openPanel,
  closePanel,
  pause: transport.pause,
})

export const useBarScope = () => {
  const selectionScope = useSelector(
    editorStore,
    (state) => currentSelection(state)?.scope ?? null
  )
  const menu = useSelector(toolStore, (state) => state.menu)
  return barScope(selectionScope, menu)
}

editorStore.subscribe((state) => {
  if (state.history === seen.history && state.selection === seen.selection)
    return
  const scope = currentSelection(state)?.scope ?? null
  const projectChanged = state.history.present.id !== seen.history.present.id
  const scopeChanged = scope !== seen.scope
  seen.history = state.history
  seen.selection = state.selection
  seen.scope = scope
  if (projectChanged) {
    closeMenu()
    return
  }
  if (scopeChanged) closePanel()
})

const seen = {
  history: editorStore.state.history,
  selection: editorStore.state.selection,
  scope: currentSelection(editorStore.state)?.scope ?? null,
}
