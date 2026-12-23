import { initialView } from '@/editor/editor-session'
import {
  currentSelection,
  edit,
  editorStore,
  select,
} from '@/editor/editor-store'
import { onPlayhead, playbackRate, seekPlayback } from '@/editor/playback'
import { decodeViewSession } from '@/editor/session/view-session'
import {
  analyzeStabilization,
  motionProgress,
  stabilizationStore,
} from '@/editor/stabilize/stabilize-store'
import { playheadUs } from '@/editor/transport'
import { mediaStore } from '@/media/media-store'
import { trimProxies } from '@/media/proxy-budget'
import { holdProxyQueue, releaseProxyQueue } from '@/media/proxy-queue'
import { loadProject, readSession } from '@/projects/project-storage'

export const e2eHandle = {
  editorStore,
  mediaStore,
  stabilizationStore,
  motionProgress,
  analyzeStabilization,
  holdProxyQueue,
  releaseProxyQueue,
  trimProxies,
  edit,
  select,
  currentSelection,
  loadProject,
  savedView: async (id: string) => decodeViewSession(await readSession(id)),
  initialView,
  playheadUs,
  playbackRate,
  movePlayhead: seekPlayback,
  onPlayhead,
}

Object.assign(window, { trimo: e2eHandle })
