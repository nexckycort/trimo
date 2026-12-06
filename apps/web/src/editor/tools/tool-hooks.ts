import { useSelector } from '@tanstack/react-store'
import { currentSelection, editorStore, liveProject } from '../editor-store'
import { selectedClipOf } from './selected'
import { toolStateOf } from './tool-store'
import type { ToolState } from './types'

export const useToolState = <T>(selector: (state: ToolState) => T) =>
  useSelector(editorStore, (state) => selector(toolStateOf(state)))

export const useSelectedClip = () => useToolState(selectedClipOf)

export const useLiveSelectedClip = () =>
  useSelector(editorStore, (state) =>
    selectedClipOf({
      project: liveProject(state),
      selection: currentSelection(state),
    })
  )
