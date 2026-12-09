import { apply } from './apply'
import { getCapabilities } from './capabilities'
import { undo, redo } from './history'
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
  'capabilities.get': () => getCapabilities(navigator.gpu !== undefined),
  'edit.apply': apply,
  'edit.undo': undo,
  'edit.redo': redo,
  'transport.set': transport,
  'projects.list': listProjects,
  'projects.create': createProjectCommand,
  'projects.open': openProjectCommand,
  'ready.wait': waitUntilReady,
  'jobs.wait': waitUntilReady,
}
