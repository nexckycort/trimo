import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { createStoredProject } from '@/projects/project-storage'
import { loadProjects, projectsStore } from '@/projects/projects-store'
import type { AgentCommandHandler } from '../dispatch'
import { navigateToEditor } from '../navigation'
import { currentRevision } from '../revision'
import { projectList } from './model'
import { currentState } from './state'

const CreateParams = Schema.Struct({ name: Schema.optional(Schema.String) })
const OpenParams = Schema.Struct({ projectId: Schema.String })
const ListParams = Schema.Union([
  Schema.Struct({}),
  Schema.Undefined,
  Schema.Null,
])

export const listProjects: AgentCommandHandler = async (params) => {
  const decoded = Schema.decodeUnknownResult(ListParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError('bad_request', 'List projects takes no arguments')
  await loadProjects()
  return projectList(
    projectsStore.state.projects.map(
      ({ id, name, durationUs, clipCount, updatedAt, openedAt }) => ({
        id,
        name,
        durationUs,
        clipCount,
        updatedAt,
        openedAt,
      })
    )
  )
}

export const createProjectCommand: AgentCommandHandler = async (params) => {
  const decoded = Schema.decodeUnknownResult(CreateParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid project creation request',
      String(decoded.failure)
    )
  const projectId = await createStoredProject(decoded.success.name)
  await navigateToEditor(projectId)
  return { projectId, revision: currentRevision() }
}

export const openProjectCommand: AgentCommandHandler = async (params) => {
  const decoded = Schema.decodeUnknownResult(OpenParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid project request',
      String(decoded.failure)
    )
  await navigateToEditor(decoded.success.projectId)
  if (editorStore.state.history.present.id !== decoded.success.projectId)
    throw new AgentError(
      'open_failed',
      'The requested project could not be opened'
    )
  return {
    projectId: decoded.success.projectId,
    revision: currentRevision(),
    state: await currentState(),
  }
}
