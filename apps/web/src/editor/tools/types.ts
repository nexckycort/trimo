import type { HotkeyChord } from '@tanstack/react-hotkeys'
import type { Project } from '@trimo/core'
import type { ComponentType, SVGProps } from 'react'
import type { Selection, SelectionScope } from '../selection'

export type MenuScope = `menu:${string}`

export type ToolScope = 'root' | SelectionScope | MenuScope

export type ToolState = { project: Project; selection: Selection | null }

export type ToolPressContext = ToolState & {
  playheadUs: number
  edit: (change: (project: Project) => Project) => void
  select: (selection: Selection | null) => void
  openPanel: (toolId: string) => void
  closePanel: () => void
  pause: () => void
}

type ToolBase = {
  id: string
  label: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
  scope: ToolScope
  order: number
  shortcut?: readonly HotkeyChord[]
  tone?: 'default' | 'destructive'
  isEnabled?: (state: ToolState) => boolean
  isVisible?: (state: ToolState) => boolean
}

export type ActionTool = ToolBase & {
  onPress: (context: ToolPressContext) => void | Promise<void>
}

export type PanelTool = ToolBase & { panel: ComponentType }

export type MenuTool = ToolBase & { menu: MenuScope }

export type Tool = ActionTool | PanelTool | MenuTool
