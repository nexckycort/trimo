import { decodeProject, encodeProject, type Project } from '@trimo/core'
import { Schema } from 'effect'
import { projectMedia, writeMediaReferences } from '@/storage/media-references'
import { listFiles, readText, removeFile, writeText } from '@/storage/opfs'
import { PROJECTS_DIR } from './projects-index'

const CheckpointMetadata = Schema.Struct({
  name: Schema.String,
  savedAt: Schema.Int,
  revision: Schema.Int,
})
const Checkpoint = Schema.fromJsonString(
  Schema.Struct({ ...CheckpointMetadata.fields, snapshot: Schema.String })
)
const StoredMetadata = Schema.fromJsonString(CheckpointMetadata)
const METADATA = '.meta'

export const checkpointPrefix = (projectId: string) =>
  `${projectId}.checkpoint-`

export const checkpointFiles = async (projectId: string) =>
  (await listFiles(PROJECTS_DIR)).filter(
    (file) =>
      file.name.startsWith(checkpointPrefix(projectId)) &&
      !file.name.endsWith(METADATA)
  )

export const readCheckpoint = (projectId: string, json: string) => {
  const record = Schema.decodeUnknownResult(Checkpoint)(json)
  if (record._tag === 'Failure') return null
  const project = decodeProject(record.success.snapshot)
  if (project._tag !== 'Ok' || project.project.id !== projectId) return null
  return {
    name: record.success.name,
    revision: record.success.revision,
    savedAt: record.success.savedAt,
    project: project.project,
  }
}

const metadataFiles = async (projectId: string) =>
  (await listFiles(PROJECTS_DIR)).filter(
    (file) =>
      file.name.startsWith(checkpointPrefix(projectId)) &&
      file.name.endsWith(METADATA)
  )

export const listCheckpointMetadata = async (projectId: string) => {
  const entries = await Promise.all(
    (await metadataFiles(projectId)).map(async (file) =>
      Schema.decodeUnknownResult(StoredMetadata)(
        await (await file.getFile()).text()
      )
    )
  )
  return entries
    .flatMap((entry) => (entry._tag === 'Success' ? [entry.success] : []))
    .sort((a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name))
}

const checkpointPath = async (projectId: string, name: string) => {
  const key = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(name)
  )
  return `${PROJECTS_DIR}/${checkpointPrefix(projectId)}${new Uint8Array(key).toHex()}`
}

export const loadCheckpoint = async (projectId: string, name: string) => {
  const path = await checkpointPath(projectId, name)
  if ((await readText(`${path}${METADATA}`)) === null) return null
  const json = await readText(path)
  return json === null ? null : readCheckpoint(projectId, json)
}

export const saveCheckpoint = async (
  project: Project,
  name: string,
  revision: number,
  signal: AbortSignal
) =>
  navigator.locks.request(
    `trimo-checkpoint-${project.id}`,
    { signal },
    async () => {
      const path = await checkpointPath(project.id, name)
      if ((await readText(`${path}${METADATA}`)) !== null)
        return { outcome: 'duplicate' } as const
      if ((await metadataFiles(project.id)).length >= 20)
        return { outcome: 'limit' } as const
      signal.throwIfAborted()
      const savedAt = Date.now()
      await writeMediaReferences(
        path,
        JSON.stringify({
          name,
          revision,
          savedAt,
          snapshot: encodeProject(project),
        }),
        projectMedia(project)
      )
      await writeText(
        `${path}${METADATA}`,
        JSON.stringify({ name, revision, savedAt })
      )
      return { outcome: 'saved', name, revision, savedAt } as const
    }
  )

export const deleteCheckpoint = async (
  projectId: string,
  name: string,
  signal: AbortSignal
) =>
  navigator.locks.request(
    `trimo-checkpoint-${projectId}`,
    { signal },
    async () => {
      const path = await checkpointPath(projectId, name)
      const listed = (await readText(`${path}${METADATA}`)) !== null
      await removeFile(`${path}${METADATA}`)
      await removeFile(path)
      return listed
    }
  )
