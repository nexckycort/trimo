import { useEffect } from 'react'
import { redoWithNotice, undoWithNotice } from './history-notice'
import {
  seekPlayback,
  seekToEnd,
  shuttle,
  stepFrames,
  timelineKey,
  togglePlayback,
} from './playback'
import { togglePreviewFullscreen } from './preview/fullscreen'
import { keyAction, type KeyAction } from './timeline/keys'
import { OPEN_DIALOG } from './tools/press-tool'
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

const TIMELINE_ACTIONS: Record<KeyAction, (() => void) | undefined> = {
  undo: undoWithNotice,
  redo: redoWithNotice,
  split: () => timelineKey('split'),
  splitBack: () => timelineKey('splitBack'),
  splitForward: () => timelineKey('splitForward'),
  delete: () => timelineKey('delete'),
  copy: () => timelineKey('copy'),
  cut: () => timelineKey('cut'),
  paste: () => timelineKey('paste'),
  selectAll: () => timelineKey('selectAll'),
  zoomIn: () => timelineKey('zoomIn'),
  zoomOut: () => timelineKey('zoomOut'),
  fit: () => timelineKey('fit'),
  stepBack: () => timelineKey('stepBack'),
  stepForward: () => timelineKey('stepForward'),
  cancel: () => timelineKey('cancel'),
}

const TYPES_TEXT =
  'input, textarea, select, [contenteditable="true"], [role=textbox], [role=dialog], [role=alertdialog], [role=menu]'
const PRESSES_ON_SPACE = 'button, a[href]'

export const useTransportKeys = ({ timeline = true } = {}) =>
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (event.defaultPrevented || target?.closest(TYPES_TEXT)) return
      if (document.querySelector(OPEN_DIALOG)) return
      const action = transportAction(event)
      if (action) {
        if (action === 'toggle' && target?.closest(PRESSES_ON_SPACE)) return
        event.preventDefault()
        ACTIONS[action]()
        return
      }
      const key = keyAction(event)
      const run =
        key && (timeline || key === 'undo' || key === 'redo')
          ? TIMELINE_ACTIONS[key]
          : undefined
      if (!run) return
      event.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [timeline])
