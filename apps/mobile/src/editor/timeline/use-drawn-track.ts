import {
  audioClipEndUs,
  layoutClips,
  overlayEndUs,
  type Project,
  projectEndUs,
} from '@trimo/core'
import { useLayoutEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { useEditor } from '../editor-store'

type EditorSnapshot = ReturnType<typeof useEditor.getState>

export const scrollEnd = (project: Project) =>
  Math.max(
    projectEndUs(project),
    ...project.audioClips.map(audioClipEndUs),
    ...project.overlays.map(overlayEndUs)
  )

const track = (state: EditorSnapshot) => {
  const project = state.history.present
  return {
    durationUs: scrollEnd(project),
    selectedIndex: project.clips.findIndex(
      (clip) => clip.id === state.selectedClipId
    ),
    selectedCutIndex: project.clips.findIndex(
      (clip) => clip.id === state.selectedTransitionId
    ),
  }
}

export const useDrawnTrack = () => {
  const clips = useSharedValue(() =>
    layoutClips(useEditor.getState().history.present.clips)
  )
  const info = useSharedValue(() => track(useEditor.getState()))
  const trimDeltaUs = useSharedValue(0)

  useLayoutEffect(() => {
    const update = (state: EditorSnapshot, previous?: EditorSnapshot) => {
      const project = state.history.present
      const before = previous?.history.present
      if (project.clips !== before?.clips) {
        clips.set(layoutClips(project.clips))
        trimDeltaUs.set(0)
      }
      if (
        project.clips !== before?.clips ||
        project.audioClips !== before.audioClips ||
        project.overlays !== before.overlays ||
        project.texts !== before.texts ||
        state.selectedClipId !== previous?.selectedClipId ||
        state.selectedTransitionId !== previous?.selectedTransitionId
      )
        info.set(track(state))
    }
    update(useEditor.getState())
    return useEditor.subscribe(update)
  }, [clips, info, trimDeltaUs])

  return { clips, info, trimDeltaUs }
}
