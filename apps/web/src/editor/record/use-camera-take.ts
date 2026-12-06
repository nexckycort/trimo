import type { Asset } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { type CameraRecording, startCameraRecording } from './camera-capture'
import {
  pauseClock,
  type RecordingClock,
  resumeClock,
  startClock,
} from './recording-clock'

type Take = { recording: CameraRecording; clock: RecordingClock }

export function useCameraTake(onSaved: (asset: Asset) => void) {
  const [take, setTake] = useState<Take | null>(null)
  const [busy, setBusy] = useState(false)
  const active = useRef<CameraRecording | null>(null)

  useEffect(() => () => void active.current?.cancel(), [])

  const start = (stream: MediaStream) => {
    setBusy(true)
    void startCameraRecording(stream, () => {
      active.current = null
      setTake(null)
      toast.error(strings.recorder.recordFailed, {
        description: strings.recorder.recordFailedBody,
      })
    })
      .then(
        (recording) => {
          active.current = recording
          setTake({ recording, clock: startClock(performance.now()) })
        },
        () =>
          toast.error(strings.recorder.recordFailed, {
            description: strings.recorder.recordFailedBody,
          })
      )
      .finally(() => setBusy(false))
  }

  const stop = (current: Take) => {
    setBusy(true)
    active.current = null
    void current.recording
      .stop()
      .then(
        (asset) => {
          setTake(null)
          if (asset) onSaved(asset)
        },
        () => {
          setTake(null)
          toast.error(strings.recorder.saveFailed, {
            description: strings.webRecorder.saveFailedBody,
          })
        }
      )
      .finally(() => setBusy(false))
  }

  const togglePause = (current: Take) => {
    const now = performance.now()
    if (current.clock.pausedAt === null) current.recording.pause()
    else current.recording.resume()
    setTake({
      ...current,
      clock:
        current.clock.pausedAt === null
          ? pauseClock(current.clock, now)
          : resumeClock(current.clock, now),
    })
  }

  return { current: take, busy, start, stop, togglePause }
}
