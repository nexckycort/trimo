import { toEngineTimeline } from '@trimo/core'
import { editorStore } from '@/editor/editor-store'
import { STICKERS } from '@/editor/stickers/stickers'
import { TEXT_FONTS } from '@/editor/text/fonts'
import { sourceFrameRate } from '@/export/export-settings'
import { analyzeMedia } from '../analysis/analyze-media'
import { iterationHandlers } from '../iteration/commands'
import { assertInspectionIdle } from '../iteration/frames'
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
import { addVisualizer } from './visualizer'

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
  'transport.set': (
    params: unknown,
    context: Parameters<typeof transport>[1]
  ) => {
    assertInspectionIdle()
    return transport(params, context)
  },
  'projects.list': listProjects,
  'projects.create': createProjectCommand,
  'projects.open': openProjectCommand,
  'ready.wait': waitUntilReady,
  'jobs.reverse': reverse,
  'jobs.freeze': freeze,
  'jobs.visualizer': addVisualizer,
  'export.run': (
    params: unknown,
    context: Parameters<typeof exportProject>[1]
  ) => {
    assertInspectionIdle()
    return exportProject(params, context)
  },
  'frame.capture': (
    params: unknown,
    context: Parameters<typeof captureFrame>[1]
  ) => {
    assertInspectionIdle()
    return captureFrame(params, context)
  },
  'media.analyze': analyzeMedia,
  ...iterationHandlers,
}
