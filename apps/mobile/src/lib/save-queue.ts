import type { Project } from '@trimo/core'
import { saveProject } from './project-storage'

const SAVE_DELAY_MS = 400

let pending: { project: Project; timer: ReturnType<typeof setTimeout> } | null =
  null
let saving = Promise.resolve()

export const scheduleSave = (project: Project) => {
  if (pending) clearTimeout(pending.timer)
  pending = {
    project,
    timer: setTimeout(() => void flushSave(), SAVE_DELAY_MS),
  }
}

export const flushSave = () => {
  if (!pending) return saving
  clearTimeout(pending.timer)
  const project = pending.project
  pending = null
  saving = saving.then(() => saveProject(project)).catch(() => undefined)
  return saving
}
