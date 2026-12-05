import { create } from 'zustand'

const HANDOVER_TIMEOUT_MS = 1500

type Sync = { sent: number; applied: number }

const usePreviewSync = create<Sync>()(() => ({ sent: 0, applied: 0 }))

export const sentTimelineRevision = () => usePreviewSync.getState().sent

export const markTimelineSent = (sent: number) =>
  usePreviewSync.setState({ sent })

export const markTimelineApplied = (applied: number) =>
  usePreviewSync.setState({ applied })

export const afterPreviewSync = (
  done: () => void,
  timeoutMs = HANDOVER_TIMEOUT_MS
) => {
  const from = usePreviewSync.getState().sent
  const finish = () => {
    stop()
    done()
  }
  const unsubscribe = usePreviewSync.subscribe(
    (state) => state.sent > from && state.applied === state.sent && finish()
  )
  const timer = setTimeout(finish, timeoutMs)
  const stop = () => {
    unsubscribe()
    clearTimeout(timer)
  }
  return stop
}
