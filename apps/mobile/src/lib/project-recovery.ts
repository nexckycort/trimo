import {
  decodeProject,
  type Project,
  PROJECT_VERSION,
  projectProblem,
} from '@trimo/core'
import { recoverPreviousProject } from '@trimo/core/undo-history'

export const recoverSavedProject = async (
  id: string,
  previous: Project | null,
  read: (suffix: string) => Promise<string | null>
) => {
  const candidate = async (suffix: string) => {
    try {
      const json = await read(suffix)
      if (!json) return null
      const decoded = decodeProject(json)
      return decoded._tag === 'Ok' && decoded.project.id === id
        ? decoded.project
        : null
    } catch {
      return null
    }
  }
  const pending = await candidate('.json.tmp')
  if (pending && (!previous || pending.updatedAt > previous.updatedAt))
    return pending
  if (previous) return previous
  const stagedHistory = await read('.history.tmp').catch(() => null)
  const recovered = recoverPreviousProject(stagedHistory, id)
  if (recovered) return recovered
  const findBackup = async (version: number): Promise<Project | null> => {
    if (version < 1) return null
    return (await candidate(`.v${version}.backup`)) ?? findBackup(version - 1)
  }
  return findBackup(PROJECT_VERSION - 1)
}

export const verifyProjectSave = (json: string, id: string) => {
  const decoded = decodeProject(json)
  if (decoded._tag !== 'Ok' || decoded.project.id !== id)
    throw new Error(
      `Project save failed validation → Caused by: ${projectProblem(json) ?? 'another project id'}`
    )
}

export const stageProject = async (
  id: string,
  json: string,
  file: { write: (value: string) => unknown; text: () => Promise<string> }
) => {
  await file.write(json)
  if ((await file.text()) !== json) {
    await file.write(json)
    if ((await file.text()) !== json)
      throw new Error('Incomplete project write')
  }
  verifyProjectSave(json, id)
}
