import type { Project, Template } from '@trimo/core'
import { create } from 'zustand'

const EDITOR_OPEN_TIMEOUT_MS = 5000

export const useBusy = create(() => ({ pending: 0, openingEditor: false }))

export const busyWhile = <T>(task: () => Promise<T>) => {
  useBusy.setState((state) => ({ pending: state.pending + 1 }))
  return task().finally(() =>
    useBusy.setState((state) => ({ pending: state.pending - 1 }))
  )
}

let freshProject: { project: Project; template?: Template } | undefined
let timeout: ReturnType<typeof setTimeout> | undefined

export const busyUntilEditorOpens = (
  project?: Project,
  template?: Template
) => {
  freshProject = project ? { project, template } : undefined
  clearTimeout(timeout)
  useBusy.setState({ openingEditor: true })
  timeout = setTimeout(editorOpened, EDITOR_OPEN_TIMEOUT_MS)
}

export const takeFreshProject = (id: string) => {
  if (freshProject?.project.id !== id) return null
  const fresh = freshProject
  freshProject = undefined
  return { _tag: 'Ok' as const, ...fresh }
}

export const editorOpened = () => {
  clearTimeout(timeout)
  freshProject = undefined
  useBusy.setState({ openingEditor: false })
}
