import { useSelector } from '@tanstack/react-store'
import { editorStore } from '../editor-store'
import { selectedClipOf } from './selected'
import { toolStateOf } from './tool-store'
import type { ToolState } from './types'

export const useToolState = <T>(selector: (state: ToolState) => T) =>
  useSelector(editorStore, (state) => selector(toolStateOf(state)))

export const useSelectedClip = () => useToolState(selectedClipOf)
