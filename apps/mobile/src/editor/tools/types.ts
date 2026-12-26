import type { Project } from '@trimo/core'
import type { SymbolViewProps } from 'expo-symbols'
import type { ComponentType, RefObject } from 'react'
import type { SharedValue } from 'react-native-reanimated'
import type { PreviewViewRef } from 'trimo-engine'
import type { Selection, SelectionScope } from '../selection'
import type { PlaybackRange } from '../use-playback'

export type MenuScope = `menu:${string}`

export type ToolScope = 'root' | SelectionScope | MenuScope

export type ToolState = { project: Project; selection: Selection | null }

export type ToolContextValue = {
  playheadUs: SharedValue<number>
  playing: SharedValue<boolean>
  previewRef: RefObject<PreviewViewRef | null>
  play: () => Promise<void>
  playRange: (range: PlaybackRange) => Promise<void>
  pause: () => Promise<void>
  seek: (timeUs: number) => void
  edit: (change: (project: Project) => Project) => void
  select: (selection: Selection | null) => void
  openPanel: (toolId: string) => void
  closePanel: () => void
}

export type ToolPressContext = ToolContextValue & ToolState

type ToolBase = {
  id: string
  label: string
  symbol: SymbolViewProps['name']
  scope: ToolScope
  order: number
  tone?: 'default' | 'destructive'
  isEnabled?: (state: ToolState) => boolean
  isVisible?: (state: ToolState) => boolean
  playheadRanges?: (state: ToolState) => readonly number[]
  host?: ComponentType
}

export type ActionTool = ToolBase & {
  onPress: (context: ToolPressContext) => void | Promise<void>
}

export type PanelTool = ToolBase & {
  panel: ComponentType
  snapPoints?: readonly number[]
  coversTransport?: boolean
}

export type MenuTool = ToolBase & { menu: MenuScope }

export type Tool = ActionTool | PanelTool | MenuTool
