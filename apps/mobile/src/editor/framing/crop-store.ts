import { CLIP_FRAMING, type Project } from '@trimo/core'
import { create } from 'zustand'
import { useEditor } from '../editor-store'
import { useToolStore } from '../tools/tool-store'
import type { CropRatio } from './framing-math'

export const CROP_TOOL_ID = 'clip.crop'

const useCropStore = create<{
  clipId: string | null
  ratio: CropRatio
}>()(() => ({ clipId: null, ratio: 'free' }))

export const useCropRatio = (clipId: string | undefined): CropRatio =>
  useCropStore((state) => (state.clipId === clipId ? state.ratio : 'free'))

export const setCropRatio = (clipId: string, ratio: CropRatio) =>
  useCropStore.setState({ clipId, ratio })

export const useCroppingClipId = () => {
  const cropping = useToolStore((state) => state.panelId === CROP_TOOL_ID)
  const clipId = useEditor((state) => state.selectedClipId)
  return cropping ? clipId : null
}

export const showUncropped = (
  project: Project,
  clipId: string | null
): Project =>
  clipId === null
    ? project
    : {
        ...project,
        clips: project.clips.map((clip) =>
          clip.id === clipId ? { ...clip, ...CLIP_FRAMING } : clip
        ),
      }
