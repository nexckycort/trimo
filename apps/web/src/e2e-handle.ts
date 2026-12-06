import { initialView } from '@/editor/editor-session'
import { currentSelection, edit, editorStore } from '@/editor/editor-store'
import { decodeViewSession } from '@/editor/session/view-session'
import { writePlayheadUs } from '@/editor/timeline/playhead'
import { playheadUs, transport } from '@/editor/transport'
import { loadProject, readSession } from '@/projects/project-storage'

export const e2eHandle = {
  editorStore,
  edit,
  currentSelection,
  loadProject,
  savedView: async (id: string) => decodeViewSession(await readSession(id)),
  initialView,
  playheadUs,
  movePlayhead: (timeUs: number) => writePlayheadUs(transport.playhead, timeUs),
}

Object.assign(window, { trimo: e2eHandle })
