import { AgentError, CheckpointRequest } from '@trimo/agent'
import { Schema } from 'effect'
import { edit } from '@/editor/editor-store'
import {
  deleteCheckpoint,
  listCheckpointMetadata,
  loadCheckpoint,
  saveCheckpoint,
} from '@/projects/project-checkpoints'
import type { AgentCommandHandler } from '../dispatch'
import { checkRevision, currentRevision, openProject } from '../revision'

const namedCheckpoint = (params: unknown) => {
  const decoded = Schema.decodeUnknownResult(CheckpointRequest)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError('bad_request', 'Invalid checkpoint name or revision')
  return decoded.success
}

export const saveNamedCheckpoint: AgentCommandHandler = async (
  params,
  context
) => {
  const request = namedCheckpoint(params)
  const project = openProject()
  checkRevision(request.ifRevision)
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
  const project = openProject()
  return {
    projectId: project.id,
    checkpoints: await listCheckpointMetadata(project.id),
  }
}

export const deleteNamedCheckpoint: AgentCommandHandler = async (
  params,
  context
) => {
  const request = namedCheckpoint(params)
  const project = openProject()
  if (!(await deleteCheckpoint(project.id, request.name, context.signal)))
    throw new AgentError(
      'not_found',
      'The checkpoint was not found in this project'
    )
  return { projectId: project.id, name: request.name, deleted: true }
}

export const restoreCheckpoint: AgentCommandHandler = async (
  params,
  context
) => {
  const request = namedCheckpoint(params)
  const project = openProject()
  const revision = currentRevision()
  checkRevision(request.ifRevision)
  const checkpoint = await loadCheckpoint(project.id, request.name)
  context.signal.throwIfAborted()
  checkRevision(revision)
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
