import { Schema } from 'effect'
import {
  canRedo,
  canUndo,
  currentSelection,
  editorStore,
} from '@/editor/editor-store'
import { playbackStore, playheadUs } from '@/editor/playback'
import { isExporting } from '@/export/export-status'
import { pendingCount } from '@/export/stabilization-wait'
import { mediaStore } from '@/media/media-store'
import { pendingProxy } from '@/media/proxy-queue'
import { decodeParams } from '../decode-params'
import type { AgentCommandHandler } from '../dispatch'
import { currentRevision } from '../revision'
import { hasGpuAdapter } from './capabilities'
import { createStateSnapshot, routeForPath } from './model'

const StateParams = Schema.Struct({
  detail: Schema.optional(Schema.Literals(['summary', 'full'])),
})

export const getState: AgentCommandHandler = (params) => {
  const input = decodeParams(StateParams, params, 'Invalid state request')
  const state = editorStore.state
  return currentState(input.detail ?? 'summary', state)
}

export const currentState = async (
  detail: 'summary' | 'full' = 'summary',
  state = editorStore.state
) => {
  const project = state.history.present.id ? state.history.present : null
  const mediaFiles = mediaStore.state
  const pendingProxies = new Set(
    project ? Object.keys(project.assets).filter((id) => pendingProxy(id)) : []
  )
  return createStateSnapshot({
    project,
    mediaFiles,
    pendingProxies,
    revision: currentRevision(),
    playheadUs: playheadUs(),
    playing: playbackStore.state.playing,
    selection: currentSelection(state),
    canUndo: canUndo(state),
    canRedo: canRedo(state),
    proxiesPending: pendingProxies.size,
    stabilizationPending: project ? pendingCount(project) : 0,
    exporting: isExporting(),
    route: routeForPath(location.pathname),
    tabVisible: document.visibilityState === 'visible',
    gpu: await hasGpuAdapter(navigator.gpu),
    detail,
  })
}
