import { AgentError } from '@trimo/agent'
import { editorStore } from '@/editor/editor-store'

export const createRevisionTracker = <T>(initial: T) => {
  let current = initial
  let revision = 0
  return {
    observe: (next: T) => {
      if (next !== current) {
        current = next
        revision += 1
      }
      return revision
    },
    value: () => revision,
  }
}

const revisionTracker = createRevisionTracker(editorStore.state.history.present)

editorStore.subscribe((state) => {
  revisionTracker.observe(state.history.present)
})

export const currentRevision = () => revisionTracker.value()

export const checkRevision = (expected: number | undefined) => {
  if (expected !== undefined && expected !== currentRevision())
    throw new AgentError(
      'stale_state',
      'The project changed since the agent last read it'
    )
}

export const openProject = () => {
  const project = editorStore.state.history.present
  if (!project.id) throw new AgentError('no_project', 'Open a project first')
  return project
}
