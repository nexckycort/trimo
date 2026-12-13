import { toEngineTimeline } from '@trimo/core'
import { editorStore } from '@/editor/editor-store'
import { STICKERS } from '@/editor/stickers/stickers'
import { TEXT_FONTS } from '@/editor/text/fonts'
import { sourceFrameRate } from '@/export/export-settings'
import { analyzeMedia } from '../analysis/analyze-media'
import { apply } from './apply'
import { getCapabilities, hasGpuAdapter } from './capabilities'
import {
  deleteNamedCheckpoint,
  listCheckpoints,
  restoreCheckpoint,
  saveNamedCheckpoint,
} from './checkpoints'
import { exportProject } from './export'
import { captureFrame } from './frame'
import { undo, redo } from './history'
import { freeze, reverse } from './jobs'
import {
  listProjects,
  createProjectCommand,
  openProjectCommand,
} from './projects'
import { waitUntilReady } from './ready'
import { getState } from './state'
import { transport } from './transport'

export const commandHandlers = {
  'state.get': getState,
  'capabilities.get': async () => {
    const project = editorStore.state.history.present
    const openProject = project.id ? project : null
    const sourceFps = openProject
      ? await sourceFrameRate(toEngineTimeline(openProject)).catch(() => 0)
      : 0
    return getCapabilities(
      await hasGpuAdapter(navigator.gpu),
      TEXT_FONTS.map((font) => font.id),
      STICKERS.map((sticker) => sticker.name),
      openProject,
      sourceFps
    )
  },
  'edit.apply': apply,
  'checkpoints.save': saveNamedCheckpoint,
  'checkpoints.list': listCheckpoints,
  'checkpoints.restore': restoreCheckpoint,
  'checkpoints.delete': deleteNamedCheckpoint,
  'edit.undo': undo,
  'edit.redo': redo,
  'transport.set': transport,
  'projects.list': listProjects,
  'projects.create': createProjectCommand,
  'projects.open': openProjectCommand,
  'ready.wait': waitUntilReady,
  'jobs.reverse': reverse,
  'jobs.freeze': freeze,
  'export.run': exportProject,
  'frame.capture': captureFrame,
  'media.analyze': analyzeMedia,
}
