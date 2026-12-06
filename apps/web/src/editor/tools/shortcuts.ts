import { isToolEnabled, isToolVisible } from './scope'
import type { Tool, ToolState } from './types'

type KeyInput = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export const shortcutOf = (event: KeyInput) => {
  const key = event.key.toLowerCase()
  if (event.altKey || MODIFIERS.has(key)) return null
  return [
    event.ctrlKey || event.metaKey ? 'mod' : null,
    event.shiftKey ? 'shift' : null,
    key,
  ]
    .filter((part) => part !== null)
    .join('+')
}

const MODIFIERS = new Set(['shift', 'control', 'meta', 'alt', 'altgraph'])

export type EditorKeyAction = 'back' | 'undo' | 'redo'

export const editorKeyAction = (shortcut: string): EditorKeyAction | null =>
  EDITOR_KEYS[shortcut] ?? null

const EDITOR_KEYS: Partial<Record<string, EditorKeyAction>> = {
  escape: 'back',
  'mod+z': 'undo',
  'mod+shift+z': 'redo',
  'mod+y': 'redo',
}

export const toolForShortcut = (
  tools: readonly Tool[],
  shortcut: string,
  state: ToolState
) =>
  tools.find(
    (tool) =>
      tool.shortcut?.includes(shortcut) === true &&
      isToolVisible(tool, state) &&
      isToolEnabled(tool, state)
  )

export const shortcutLabel = (shortcut: string, mac: boolean) =>
  shortcut
    .split('+')
    .map((part) => (mac ? MAC_KEYS : PC_KEYS)[part] ?? part.toUpperCase())
    .join(mac ? '' : '+')

const PC_KEYS: Partial<Record<string, string>> = {
  mod: 'Ctrl',
  shift: 'Shift',
  delete: 'Del',
  backspace: 'Backspace',
  enter: 'Enter',
}

const MAC_KEYS: Partial<Record<string, string>> = {
  mod: '⌘',
  shift: '⇧',
  delete: '⌦',
  backspace: '⌫',
  enter: '↩',
}
