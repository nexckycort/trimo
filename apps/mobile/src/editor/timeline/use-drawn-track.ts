import {
  audioClipEndUs,
  layoutClips,
  overlayEndUs,
  type Project,
  projectEndUs,
} from '@trimo/core'
import { useLayoutEffect } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import { scheduleOnRuntimeWithId, UIRuntimeId } from 'react-native-worklets'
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
      const placed =
        project.clips !== before?.clips ? layoutClips(project.clips) : null
      if (
        !before ||
        placed ||
        project.audioClips !== before.audioClips ||
        project.overlays !== before.overlays ||
        project.texts !== before.texts ||
        state.selectedClipId !== previous?.selectedClipId ||
        state.selectedTransitionId !== previous?.selectedTransitionId
      ) {
        const next = track(state)
        const edited = before !== undefined && placed !== null
        scheduleOnRuntimeWithId(UIRuntimeId, () => {
          'worklet'
          if (placed) {
            clips.set(placed)
            trimDeltaUs.set(0)
          }
          info.set(next)
          if (edited) {
            const runtime = globalThis as typeof globalThis & {
              __mapperRun?: () => void
            }
            // oxlint-disable-next-line no-underscore-dangle -- Reanimated uses this hook to flush event updates before the frame finalizer.
            runtime.__mapperRun?.()
          }
        })
      }
    }
    update(useEditor.getState())
    return useEditor.subscribe(update)
  }, [clips, info, trimDeltaUs])

  return { clips, info, trimDeltaUs }
}
