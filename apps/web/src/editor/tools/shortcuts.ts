import type { HotkeyChord } from '@tanstack/react-hotkeys'
import { isToolEnabled, isToolVisible } from './scope'
import type { Tool, ToolState } from './types'

export const shortcutsOf = (tools: readonly Tool[]) => [
  ...new Set(tools.flatMap((tool) => tool.shortcut ?? [])),
]

export const toolForShortcut = (
  tools: readonly Tool[],
  shortcut: HotkeyChord,
  state: ToolState
) =>
  tools.find(
    (tool) =>
      tool.shortcut?.includes(shortcut) === true &&
      isToolVisible(tool, state) &&
      isToolEnabled(tool, state)
  )
