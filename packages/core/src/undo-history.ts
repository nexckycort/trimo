import { Option, Schema } from 'effect'
import { type History, redo, undo } from './history.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import type { Project } from './project.ts'

const SAVED_HISTORY_BYTES = 512_000

export type SavedSteps = {
  past: readonly string[]
  future: readonly string[]
}

export const NO_SAVED_STEPS: SavedSteps = { past: [], future: [] }

type Undoable = { history: History<Project>; savedSteps: SavedSteps }

const SavedHistory = Schema.Struct({
  version: Schema.Literal(1),
  updatedAt: Schema.Number,
  past: Schema.Array(Schema.String),
  future: Schema.Array(Schema.String),
})
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(SavedHistory))

export const encodeHistory = (
  { history, savedSteps }: Undoable,
  budget = SAVED_HISTORY_BYTES
) => {
  const saved = {
    version: 1,
    updatedAt: history.present.updatedAt,
    past: [] as string[],
    future: [] as string[],
  }
  const encoder = new TextEncoder()
  let left = budget - encoder.encode(JSON.stringify(saved)).length
  const append = (steps: string[], nearestFirst: readonly (() => string)[]) => {
    nearestFirst.every((encode) => {
      const step = encode()
      const size =
        encoder.encode(JSON.stringify(step)).length + (steps.length ? 1 : 0)
      if (size > left) return false
      left -= size
      steps.push(step)
      return true
    })
  }
  append(saved.past, [
    ...history.past.map(lazily).reverse(),
    ...savedSteps.past.map(kept).reverse(),
  ])
  saved.past.reverse()
  append(saved.future, [
    ...history.future.map(lazily),
    ...savedSteps.future.map(kept),
  ])
  return JSON.stringify(saved)
}

export const recoverPreviousProject = (json: string | null, id: string) => {
  if (!json) return null
  const saved = Option.getOrNull(decode(json))
  if (!saved) return null
  for (const step of [...saved.past].reverse()) {
    const result = decodeProject(step)
    if (result._tag === 'Ok' && result.project.id === id) return result.project
  }
  return null
}

export const decodeHistory = (
  json: string | null,
  project: Project
): SavedSteps => {
  if (json === null) return NO_SAVED_STEPS
  const saved = Option.getOrNull(decode(json))
  if (!saved || saved.updatedAt !== project.updatedAt) return NO_SAVED_STEPS
  return { past: saved.past, future: saved.future }
}

export const undoStep = ({ history, savedSteps }: Undoable): Undoable => {
  const step = savedSteps.past.at(-1)
  if (history.past.length > 0 || step === undefined)
    return { history: undo(history), savedSteps }
  const project = revive(step, history.present)
  if (!project) return { history, savedSteps: { ...savedSteps, past: [] } }
  return {
    history: undo({ ...history, past: [project] }),
    savedSteps: { ...savedSteps, past: savedSteps.past.slice(0, -1) },
  }
}

export const redoStep = ({ history, savedSteps }: Undoable): Undoable => {
  const step = savedSteps.future[0]
  if (history.future.length > 0 || step === undefined)
    return { history: redo(history), savedSteps }
  const project = revive(step, history.present)
  if (!project) return { history, savedSteps: { ...savedSteps, future: [] } }
  return {
    history: redo({ ...history, future: [project] }),
    savedSteps: { ...savedSteps, future: savedSteps.future.slice(1) },
  }
}

const revive = (step: string, present: Project) => {
  const decoded = decodeProject(step)
  return decoded._tag === 'Ok' && decoded.project.id === present.id
    ? { ...decoded.project, name: present.name }
    : null
}

const lazily = (project: Project) => () => encodeProject(project)

const kept = (step: string) => () => step
