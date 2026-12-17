import { currentSelection, editorStore, select } from '../editor-store'
import { backStep, isToolEnabled, isToolVisible } from './scope'
import {
  closeMenu,
  closePanel,
  openMenu,
  openPanel,
  pressContext,
  toolStore,
} from './tool-store'
import type { Tool } from './types'

export const pressTool = (tool: Tool) => {
  const context = pressContext()
  if (!isToolVisible(tool, context) || !isToolEnabled(tool, context)) return
  if ('menu' in tool) {
    openMenu(tool.menu)
    return
  }
  if ('onPress' in tool) {
    void tool.onPress(context)
    return
  }
  if (toolStore.state.panelId === tool.id) {
    closePanel()
    return
  }
  openPanel(tool.id)
}

export const goBack = () => {
  const step = backStep({
    panelId: toolStore.state.panelId,
    selection: currentSelection(editorStore.state),
    menu: toolStore.state.menu,
  })
  if (step === 'closePanel') closePanel()
  if (step === 'clearSelection') select(null)
  if (step === 'closeMenu') closeMenu()
  return step !== null
}
