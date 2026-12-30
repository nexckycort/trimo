import { createStore } from 'zustand/vanilla'

const HANDOVER_TIMEOUT_MS = 1500

type Sync = { sent: number; applied: number }

const previewSync = createStore<Sync>()(() => ({ sent: 0, applied: 0 }))

export const sentTimelineRevision = () => previewSync.getState().sent

export const markTimelineSent = (sent: number) => previewSync.setState({ sent })

export const markTimelineApplied = (applied: number) =>
  previewSync.setState({ applied })

export const afterPreviewSync = (
  done: () => void,
  timeoutMs = HANDOVER_TIMEOUT_MS
) => {
  const from = previewSync.getState().sent
  const finish = () => {
    stop()
    done()
  }
  const unsubscribe = previewSync.subscribe(
    (state) => state.sent > from && state.applied === state.sent && finish()
  )
  const timer = setTimeout(finish, timeoutMs)
  const stop = () => {
    unsubscribe()
    clearTimeout(timer)
  }
  return stop
}
