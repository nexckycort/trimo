import { useSelector } from '@tanstack/react-store'
import { currentSelection, editorStore, liveProject } from '../editor-store'
import { selectedClipOf, selectedFilterOf, selectedOverlayOf } from './selected'
import { toolStateOf } from './tool-store'
import type { ToolState } from './types'

export const useToolState = <T>(selector: (state: ToolState) => T) =>
  useSelector(editorStore, (state) => selector(toolStateOf(state)))

export const useLiveToolState = <T>(selector: (state: ToolState) => T) =>
  useSelector(editorStore, (state) =>
    selector({
      project: liveProject(state),
      selection: currentSelection(state),
    })
  )

export const useSelectedClip = () => useToolState(selectedClipOf)

export const useLiveSelectedClip = () => useLiveToolState(selectedClipOf)

export const useSelectedOverlay = () => useToolState(selectedOverlayOf)

export const useLiveSelectedOverlay = () => useLiveToolState(selectedOverlayOf)

export const useLiveSelectedFilter = () => useLiveToolState(selectedFilterOf)
