import { type UseHotkeyDefinition, useHotkeys } from '@tanstack/react-hotkeys'
import { redoWithNotice, undoWithNotice } from './history-notice'
import { EDITOR_HOTKEYS } from './hotkeys'
import {
  seekPlayback,
  seekToEnd,
  shuttle,
  stepFrames,
  timelineKey,
  togglePlayback,
} from './playback'
import { togglePreviewFullscreen } from './preview/fullscreen'
import {
  closeSource,
  seekSource,
  seekSourceEnd,
  sourceStore,
  stepSource,
  toggleSourcePlayback,
} from './source-monitor'
import { type KeyAction, TIMELINE_HOTKEYS } from './timeline/keys'
import { goBack } from './tools/press-tool'

const oncePerPress = (run: () => void) => (event: KeyboardEvent) => {
  if (!event.repeat) run()
}

const sourceOr = (source: () => void, program: () => void) => () => {
  if (sourceStore.state.assetId === null) program()
  else source()
}

const TRANSPORT: readonly UseHotkeyDefinition[] = [
  {
    hotkey: 'Space',
    callback: oncePerPress(sourceOr(toggleSourcePlayback, togglePlayback)),
  },
  { hotkey: 'J', callback: oncePerPress(() => shuttle('j')) },
  { hotkey: 'K', callback: oncePerPress(() => shuttle('k')) },
  { hotkey: 'L', callback: oncePerPress(() => shuttle('l')) },
  { hotkey: 'F', callback: oncePerPress(togglePreviewFullscreen) },
  {
    hotkey: 'Home',
    callback: sourceOr(
      () => seekSource(0),
      () => seekPlayback(0)
    ),
  },
  { hotkey: 'End', callback: sourceOr(seekSourceEnd, seekToEnd) },
  {
    hotkey: 'ArrowLeft',
    callback: sourceOr(
      () => stepSource(-1),
      () => stepFrames(-1)
    ),
  },
  {
    hotkey: 'ArrowRight',
    callback: sourceOr(
      () => stepSource(1),
      () => stepFrames(1)
    ),
  },
]

const runTimelineKey = (action: KeyAction) => {
  if (action === 'undo') return undoWithNotice()
  if (action === 'redo') return redoWithNotice()
  timelineKey(action)
}

const HISTORY = new Set<KeyAction>(['undo', 'redo'])
const HANDLED_HERE = new Set<KeyAction>(['stepBack', 'stepForward', 'cancel'])

const TIMELINE = TIMELINE_HOTKEYS.filter((key) => !HANDLED_HERE.has(key.action))

const toDefinition = (
  key: (typeof TIMELINE_HOTKEYS)[number]
): UseHotkeyDefinition => ({
  hotkey: key.hotkey,
  callback: () => runTimelineKey(key.action),
})

const TEMPLATE_HOTKEYS = [
  ...TRANSPORT,
  ...TIMELINE.filter((key) => HISTORY.has(key.action)).map(toDefinition),
]

const PROJECT_HOTKEYS: readonly UseHotkeyDefinition[] = [
  ...TRANSPORT,
  ...TIMELINE.map(toDefinition),
  {
    hotkey: 'Escape',
    callback: oncePerPress(() => {
      if (!closeSource() && !goBack()) timelineKey('cancel')
    }),
  },
]

export const useTransportKeys = ({ timeline = true } = {}) =>
  useHotkeys(timeline ? PROJECT_HOTKEYS : TEMPLATE_HOTKEYS, EDITOR_HOTKEYS)
