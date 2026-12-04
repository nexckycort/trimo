import { filterSegmentsOf } from '@trimo/core'
import { createContext, type ReactNode, use } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useEditor } from '../editor-store'
import { toolStateOf } from './tool-store'
import type { ToolContextValue, ToolState } from './types'

const ToolContext = createContext<ToolContextValue | null>(null)

export function ToolProvider({
  value,
  children,
}: {
  value: ToolContextValue
  children: ReactNode
}) {
  return <ToolContext value={value}>{children}</ToolContext>
}

export function useTool() {
  const tool = use(ToolContext)
  if (!tool) throw new Error('useTool must be called inside the editor')
  return tool
}

export const useToolState = <T,>(selector: (state: ToolState) => T) =>
  useEditor(useShallow((state) => selector(toolStateOf(state))))

export const useSelection = () => useToolState((state) => state.selection)

export const useSelectedClip = () =>
  useEditor((state) =>
    state.history.present.clips.find((clip) => clip.id === state.selectedClipId)
  )

export const useSelectedAudioClip = () =>
  useEditor((state) =>
    state.history.present.audioClips.find(
      (audioClip) => audioClip.id === state.selectedAudioClipId
    )
  )

export const useSelectedText = () =>
  useEditor((state) =>
    state.history.present.texts.find((text) => text.id === state.selectedTextId)
  )

export const useSelectedOverlay = () =>
  useEditor((state) =>
    state.history.present.overlays.find(
      (overlay) => overlay.id === state.selectedOverlayId
    )
  )

export const useSelectedFilter = () =>
  useEditor((state) =>
    filterSegmentsOf(state.history.present).find(
      (filter) => filter.id === state.selectedFilterId
    )
  )
