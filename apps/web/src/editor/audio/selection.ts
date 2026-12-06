import { useSelector } from '@tanstack/react-store'
import { currentSelection, editorStore, liveProject } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import type { ToolState } from '../tools/types'

export const selectedAudioOf = (state: ToolState) =>
  state.selection?.scope === 'audio'
    ? state.project.audioClips.find((clip) => clip.id === state.selection?.id)
    : undefined

export const useSelectedAudio = () => useToolState(selectedAudioOf)

export const useLiveSelectedAudio = () =>
  useSelector(editorStore, (state) =>
    selectedAudioOf({
      project: liveProject(state),
      selection: currentSelection(state),
    })
  )
