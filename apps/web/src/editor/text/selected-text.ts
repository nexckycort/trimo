import { useSelector } from '@tanstack/react-store'
import { currentSelection, editorStore, liveProject } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import type { ToolState } from '../tools/types'

export const selectedTextOf = (state: ToolState) =>
  state.selection?.scope === 'text'
    ? state.project.texts.find((text) => text.id === state.selection?.id)
    : undefined

export const useSelectedText = () => useToolState(selectedTextOf)

export const useLiveSelectedText = () =>
  useSelector(editorStore, (state) =>
    selectedTextOf({
      project: liveProject(state),
      selection: currentSelection(state),
    })
  )
