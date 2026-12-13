import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import { edit, editorStore } from '@/editor/editor-store'
import {
  checkpointFiles,
  loadCheckpoint,
  readCheckpoint,
  saveCheckpoint,
} from '@/projects/project-checkpoints'
import type { AgentCommandHandler } from '../dispatch'
import { currentRevision } from '../revision'

const Named = Schema.Struct({
  name: Schema.Trimmed.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  ifRevision: Schema.optionalKey(Schema.Int),
})

const projectForCheckpoint = () => {
  const project = editorStore.state.history.present
  if (!project.id) throw new AgentError('no_project', 'Open a project first')
  return project
}

const namedCheckpoint = (params: unknown) => {
  const decoded = Schema.decodeUnknownResult(Named)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError('bad_request', 'Invalid checkpoint name or revision')
  return decoded.success
}

const validateRevision = (expected?: number) => {
  if (expected !== undefined && currentRevision() !== expected)
    throw new AgentError(
      'stale_state',
      'The project changed since the agent last read it'
    )
}

export const saveNamedCheckpoint: AgentCommandHandler = async (
  params,
  context
) => {
  const request = namedCheckpoint(params)
  const project = projectForCheckpoint()
  validateRevision(request.ifRevision)
  const saved = await saveCheckpoint(
    project,
    request.name,
    currentRevision(),
    context.signal
  )
  if (saved.outcome === 'duplicate')
    throw new AgentError(
      'duplicate_id',
      'A checkpoint with that name already exists'
    )
  if (saved.outcome === 'limit')
    throw new AgentError('invalid', 'This project already has 20 checkpoints')
  return {
    projectId: project.id,
    name: saved.name,
    revision: saved.revision,
    savedAt: saved.savedAt,
  }
}

export const listCheckpoints: AgentCommandHandler = async () => {
  const project = projectForCheckpoint()
  const checkpoints = await Promise.all(
    (await checkpointFiles(project.id)).map(async (handle) => {
      const checkpoint = readCheckpoint(
        project.id,
        await (await handle.getFile()).text()
      )
      return (
        checkpoint && {
          name: checkpoint.name,
          revision: checkpoint.revision,
          savedAt: checkpoint.savedAt,
        }
      )
    })
  )
  return {
    projectId: project.id,
    checkpoints: checkpoints
      .filter((checkpoint) => checkpoint !== null)
      .sort((a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name)),
  }
}

export const restoreCheckpoint: AgentCommandHandler = async (
  params,
  context
) => {
  const request = namedCheckpoint(params)
  const project = projectForCheckpoint()
  const revision = currentRevision()
  validateRevision(request.ifRevision)
  const checkpoint = await loadCheckpoint(project.id, request.name)
  context.signal.throwIfAborted()
  validateRevision(revision)
  if (!checkpoint)
    throw new AgentError(
      'not_found',
      'The checkpoint was not found in this project'
    )
  edit(() => checkpoint.project)
  return {
    name: checkpoint.name,
    projectId: project.id,
    revision: currentRevision(),
  }
}
