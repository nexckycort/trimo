import { useEffect, useRef, useState } from 'react'
import { useSharedValue } from 'react-native-reanimated'
import {
  afterPreviewSync,
  markTimelineSent,
  sentTimelineRevision,
} from './preview-sync-store'

export const useTimelineRevision = (timeline: string) => {
  const [sent, setSent] = useState(() => ({
    timeline,
    revision: sentTimelineRevision() + 1,
  }))
  if (sent.timeline !== timeline)
    setSent({ timeline, revision: sent.revision + 1 })

  useEffect(() => markTimelineSent(sent.revision), [sent.revision])

  return sent.revision
}

export const usePreviewHandover = () => {
  const lifts = useSharedValue(0)
  const settled = useSharedValue(0)
  const waiting = useRef<(() => void) | null>(null)

  useEffect(() => () => waiting.current?.(), [])

  const release = (lift: number) => {
    waiting.current?.()
    waiting.current = afterPreviewSync(() => settled.set(lift))
  }

  return { lifts, settled, release }
}

export const useReleasedId = (selectedId: string | null) => {
  const [selection, setSelection] = useState({
    selectedId,
    releasedId: null as string | null,
  })
  if (selection.selectedId !== selectedId)
    setSelection({ selectedId, releasedId: selection.selectedId })

  useEffect(() => {
    if (selection.releasedId === null) return undefined
    return afterPreviewSync(() =>
      setSelection((current) =>
        current === selection ? { ...current, releasedId: null } : current
      )
    )
  }, [selection])

  return selection.releasedId === selectedId ? null : selection.releasedId
}
