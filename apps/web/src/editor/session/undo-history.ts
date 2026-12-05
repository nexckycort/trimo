import {
  decodeProject,
  encodeProject,
  type History,
  type Project,
  redo,
  undo,
} from '@trimo/core'
import { Option, Schema } from 'effect'

export const SAVED_HISTORY_BYTES = 512_000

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
  const past = within(
    [
      ...history.past.map(lazily).reverse(),
      ...savedSteps.past.map(kept).reverse(),
    ],
    budget
  )
  const future = within(
    [...history.future.map(lazily), ...savedSteps.future.map(kept)],
    budget - past.reduce((bytes, step) => bytes + step.length, 0)
  )
  return JSON.stringify({
    version: 1,
    updatedAt: history.present.updatedAt,
    past: [...past].reverse(),
    future,
  })
}

export const decodeHistory = (
  json: string | null,
  project: Project
): SavedSteps => {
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
  return decoded._tag === 'Ok'
    ? { ...decoded.project, name: present.name }
    : null
}

const lazily = (project: Project) => () => encodeProject(project)

const kept = (step: string) => () => step

const within = (nearestFirst: readonly (() => string)[], budget: number) => {
  const taken: { steps: string[]; left: number } = { steps: [], left: budget }
  nearestFirst.every((encode) => {
    const step = encode()
    taken.left -= step.length
    if (taken.left >= 0) taken.steps.push(step)
    return taken.left >= 0
  })
  return taken.steps
}
