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
