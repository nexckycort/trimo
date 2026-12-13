import type { RecorderQuality } from '@trimo/core'
import { useEffect, useState } from 'react'
import { openCamera } from './camera-capture'
import { type CameraProblem, cameraProblem } from './camera-error'

type OpenedCamera = Awaited<ReturnType<typeof openCamera>>

export type CameraState =
  | { tag: 'opening' }
  | ({ tag: 'ready' } & OpenedCamera)
  | { tag: 'problem'; problem: CameraProblem }

export function useCamera(quality: RecorderQuality) {
  const [request, setRequest] = useState({
    deviceId: null as string | null,
    attempt: 0,
  })
  const [state, setState] = useState<CameraState>({ tag: 'opening' })
  const [shownQuality, setShownQuality] = useState(quality)
  if (shownQuality !== quality) {
    setShownQuality(quality)
    setState({ tag: 'opening' })
  }

  useEffect(() => {
    const closed = new AbortController()
    const opening = openCamera(request.deviceId, quality)
    opening.then(
      (camera) => {
        if (closed.signal.aborted) return
        setState({ tag: 'ready', ...camera })
        camera.stream.getVideoTracks()[0]?.addEventListener(
          'ended',
          () => {
            if (!closed.signal.aborted)
              setState({ tag: 'problem', problem: 'busy' })
          },
          { once: true }
        )
      },
      (error: unknown) => {
        if (!closed.signal.aborted)
          setState({ tag: 'problem', problem: cameraProblem(error) })
      }
    )
    return () => {
      closed.abort()
      void opening.then(
        (camera) => camera.stream.getTracks().forEach((track) => track.stop()),
        () => undefined
      )
    }
  }, [request, quality])

  const reopen = (deviceId: string | null) => {
    setState({ tag: 'opening' })
    setRequest((current) => ({ deviceId, attempt: current.attempt + 1 }))
  }

  return {
    state,
    retry: () => reopen(request.deviceId),
    switchTo: (deviceId: string) => reopen(deviceId),
  }
}
