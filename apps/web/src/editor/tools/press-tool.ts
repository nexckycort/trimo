import {
  currentSelection,
  editorStore,
  redoEdit,
  select,
  undoEdit,
} from '../editor-store'
import { toolsIn } from './registry'
import { backStep, barScope, isToolEnabled } from './scope'
import { editorKeyAction, shortcutOf, toolForShortcut } from './shortcuts'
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
  if (!isToolEnabled(tool, context)) return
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

export const handleEditorKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || ignoresKeys(event.target)) return
  const shortcut = shortcutOf(event)
  if (shortcut !== null && runShortcut(shortcut, event.repeat))
    event.preventDefault()
}

const runShortcut = (shortcut: string, repeat: boolean) => {
  const action = editorKeyAction(shortcut)
  if (action === 'back') return goBack()
  if (action === 'undo') undoEdit()
  if (action === 'redo') redoEdit()
  if (action !== null) return true
  const tool = toolForShortcut(currentTools(), shortcut, pressContext())
  if (!tool) return false
  if (!repeat) pressTool(tool)
  return true
}

const currentTools = () =>
  toolsIn(
    barScope(
      currentSelection(editorStore.state)?.scope ?? null,
      toolStore.state.menu
    )
  )

const ignoresKeys = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest('input, textarea, select, [role=dialog], [role=menu]') !==
      null)
