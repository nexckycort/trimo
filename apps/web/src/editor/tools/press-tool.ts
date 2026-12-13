import { currentSelection, editorStore, select } from '../editor-store'
import { redoWithNotice, undoWithNotice } from '../history-notice'
import { isPreviewFullscreen } from '../preview/fullscreen'
import { toolsIn } from './registry'
import { backStep, barScope, isToolEnabled, isToolVisible } from './scope'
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

export const OPEN_DIALOG =
  'dialog[open], [role=dialog]:not([data-state=closed]), [role=alertdialog]:not([data-state=closed])'

export const handleEditorKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.isComposing || ignoresKeys(event.target))
    return
  const shortcut = shortcutOf(event)
  if (shortcut === null || document.querySelector(OPEN_DIALOG)) return
  if (runShortcut(shortcut, event.repeat)) event.preventDefault()
}

const runShortcut = (shortcut: string, repeat: boolean) => {
  const action = editorKeyAction(shortcut)
  if (action === 'back') return repeat || goBack()
  if (action === 'undo') undoWithNotice()
  if (action === 'redo') redoWithNotice()
  if (action !== null) return true
  if (isPreviewFullscreen()) return false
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
  target instanceof Element &&
  ((target instanceof HTMLElement && target.isContentEditable) ||
    target.closest(
      'input, textarea, select, [role=textbox], [role=dialog], [role=alertdialog], [role=menu]'
    ) !== null)
