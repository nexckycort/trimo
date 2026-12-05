import { create } from 'zustand'

const EDITOR_OPEN_TIMEOUT_MS = 5000

export const useBusy = create(() => ({ pending: 0, openingEditor: false }))

export const busyWhile = <T>(task: () => Promise<T>) => {
  useBusy.setState((state) => ({ pending: state.pending + 1 }))
  return task().finally(() =>
    useBusy.setState((state) => ({ pending: state.pending - 1 }))
  )
}

export const busyUntilEditorOpens = () => {
  useBusy.setState({ openingEditor: true })
  setTimeout(editorOpened, EDITOR_OPEN_TIMEOUT_MS)
}

export const editorOpened = () => useBusy.setState({ openingEditor: false })
