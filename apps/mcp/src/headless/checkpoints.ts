import { AgentError } from '@trimo/agent'
import { decodeProject, type Project } from '@trimo/core'
import { Schema } from 'effect'
import { readOptionalText, writeAtomic } from './project-file.js'

const MAX_CHECKPOINTS = 20
const MAX_SIDECAR_BYTES = 64 * 1024 * 1024
const Checkpoint = Schema.Struct({
  name: Schema.String,
  revision: Schema.Int,
  savedAt: Schema.Int,
  project: Schema.Unknown,
})
const decodeSidecar = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.Literal(1),
      projectId: Schema.String,
      checkpoints: Schema.Array(Checkpoint),
    })
  )
)

export const projectCheckpoints = (projectPath: string, projectId: string) => {
  const path = `${projectPath}.checkpoints.json`
  const read = async () => {
    const text = await readOptionalText(path, MAX_SIDECAR_BYTES)
    if (text === null) return []
    const decoded = decodeSidecar(text)
    if (decoded._tag === 'Failure' || decoded.success.projectId !== projectId)
      throw new AgentError('invalid', `Invalid checkpoint sidecar: ${path}`)
    return decoded.success.checkpoints
  }
  const write = async (checkpoints: readonly (typeof Checkpoint.Type)[]) => {
    const data = JSON.stringify({ version: 1, projectId, checkpoints })
    if (Buffer.byteLength(data) > MAX_SIDECAR_BYTES)
      throw new AgentError('invalid', 'Checkpoint storage limit reached')
    await writeAtomic(path, (file) => file.writeFile(data))
  }
  return {
    async save(name: string, revision: number, project: Project) {
      const items = await read()
      if (items.some((entry) => entry.name === name))
        throw new AgentError(
          'duplicate_id',
          'A checkpoint with that name already exists'
        )
      if (items.length >= MAX_CHECKPOINTS)
        throw new AgentError(
          'invalid',
          `This project already has ${MAX_CHECKPOINTS} checkpoints`
        )
      const savedAt = Date.now()
      await write([...items, { name, revision, savedAt, project }])
      return { projectId, name, revision, savedAt }
    },
    async list() {
      return {
        projectId,
        checkpoints: (await read())
          .map((item) => ({
            name: item.name,
            savedAt: item.savedAt,
            revision: item.revision,
          }))
          .sort(
            (a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name)
          ),
      }
    },
    async load(name: string) {
      const item = (await read()).find((entry) => entry.name === name)
      if (!item)
        throw new AgentError(
          'not_found',
          'The checkpoint was not found in this project'
        )
      const decoded = decodeProject(JSON.stringify(item.project))
      if (decoded._tag !== 'Ok' || decoded.project.id !== projectId)
        throw new AgentError('invalid', `Invalid project in checkpoint ${name}`)
      return { name, revision: item.revision, project: decoded.project }
    },
    async remove(name: string) {
      const items = await read()
      if (!items.some((entry) => entry.name === name))
        throw new AgentError(
          'not_found',
          'The checkpoint was not found in this project'
        )
      await write(items.filter((entry) => entry.name !== name))
      return { projectId, name, deleted: true }
    },
  }
}
