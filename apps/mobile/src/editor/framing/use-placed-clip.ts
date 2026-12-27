import { layoutClips } from '@trimo/core'
import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useEditor } from '../editor-store'
import { useSelectedClip, useTool } from '../tools/tool-context'

export const usePlacedClip = () => {
  const clip = useSelectedClip()
  const startUs = useSelectedClipStartUs()
  const source = useClipSource(clip)
  return clip && source.width > 0 && source.height > 0
    ? { clip: { ...clip, startUs }, source }
    : null
}

export const useSeekIntoClip = () => {
  const { playheadUs, seek } = useTool()
  const span = useEditor(
    useShallow((state) => {
      const placed = layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === state.selectedClipId
      )
      return { startUs: placed?.startUs ?? 0, endUs: placed?.endUs ?? 0 }
    })
  )

  useEffect(() => {
    const timeUs = playheadUs.get()
    if (timeUs < span.startUs || timeUs >= span.endUs) seek(span.startUs)
  }, [playheadUs, seek, span])
}

export const useSelectedClipStartUs = () =>
  useEditor(
    (state) =>
      layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === state.selectedClipId
      )?.startUs ?? 0
  )

export const useClipSource = (clip: ReturnType<typeof useSelectedClip>) =>
  useEditor(
    useShallow((state) => {
      const asset = clip && state.history.present.assets[clip.assetId]
      return { width: asset?.width ?? 0, height: asset?.height ?? 0 }
    })
  )
