import { currentSelection, editorStore } from '@/editor/editor-store'
import { writePlayheadUs } from '@/editor/timeline/playhead'
import { transport } from '@/editor/transport'
import { loadProject } from '@/projects/project-storage'

export const e2eHandle = {
  editorStore,
  currentSelection,
  loadProject,
  movePlayhead: (timeUs: number) => writePlayheadUs(transport.playhead, timeUs),
}

Object.assign(window, { trimo: e2eHandle })
