import { useEffect } from 'react'
import {
  seekPlayback,
  seekToEnd,
  shuttle,
  stepFrames,
  togglePlayback,
} from './playback'
import { togglePreviewFullscreen } from './preview/fullscreen'
import {
  type TransportAction,
  transportAction,
} from './transport/transport-keys'

const ACTIONS: Record<TransportAction, () => void> = {
  toggle: togglePlayback,
  j: () => shuttle('j'),
  k: () => shuttle('k'),
  l: () => shuttle('l'),
  start: () => seekPlayback(0),
  end: seekToEnd,
  stepBack: () => stepFrames(-1),
  stepForward: () => stepFrames(1),
  fullscreen: togglePreviewFullscreen,
}

const TYPES_TEXT =
  'input, textarea, select, [contenteditable="true"], [role=textbox], [role=dialog], [role=alertdialog], [role=menu]'
const PRESSES_ON_SPACE = 'button, a[href]'

export const useTransportKeys = () =>
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (event.defaultPrevented || target?.closest(TYPES_TEXT)) return
      const action = transportAction(event)
      if (!action) return
      if (action === 'toggle' && target?.closest(PRESSES_ON_SPACE)) return
      event.preventDefault()
      ACTIONS[action]()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
