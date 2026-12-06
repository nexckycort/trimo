import type { Selection, SelectionScope } from '../selection'
import type { MenuScope, Tool, ToolScope, ToolState } from './types'

export const barScope = (
  selectionScope: SelectionScope | null,
  menu: MenuScope | null
): ToolScope => selectionScope ?? menu ?? 'root'

export type BackStep = 'closePanel' | 'clearSelection' | 'closeMenu'

export const backStep = (ui: {
  panelId: string | null
  selection: Selection | null
  menu: MenuScope | null
}): BackStep | null => {
  if (ui.panelId !== null) return 'closePanel'
  if (ui.selection !== null) return 'clearSelection'
  if (ui.menu !== null) return 'closeMenu'
  return null
}

export const isToolEnabled = (tool: Tool, state: ToolState) =>
  tool.isEnabled?.(state) ?? true

export const isToolVisible = (tool: Tool, state: ToolState) =>
  tool.isVisible?.(state) ?? true
