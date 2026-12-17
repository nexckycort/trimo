import {
  type HotkeyChord,
  type HotkeyPlatform,
  matchesKeyboardEvent,
} from '@tanstack/react-hotkeys'

export type KeyAction =
  | 'undo'
  | 'redo'
  | 'split'
  | 'splitBack'
  | 'splitForward'
  | 'delete'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'selectAll'
  | 'zoomIn'
  | 'zoomOut'
  | 'fit'
  | 'stepBack'
  | 'stepForward'
  | 'cancel'

export const TIMELINE_HOTKEYS: readonly {
  hotkey: HotkeyChord
  action: KeyAction
}[] = [
  { hotkey: 'Mod+Z', action: 'undo' },
  { hotkey: 'Mod+Shift+Z', action: 'redo' },
  { hotkey: 'Mod+Y', action: 'redo' },
  { hotkey: 'S', action: 'split' },
  { hotkey: 'Shift+S', action: 'splitBack' },
  { hotkey: 'Mod+Shift+S', action: 'splitForward' },
  { hotkey: 'Backspace', action: 'delete' },
  { hotkey: 'Delete', action: 'delete' },
  { hotkey: 'Mod+C', action: 'copy' },
  { hotkey: 'Mod+X', action: 'cut' },
  { hotkey: 'Mod+V', action: 'paste' },
  { hotkey: 'Mod+A', action: 'selectAll' },
  { hotkey: '+', action: 'zoomIn' },
  { hotkey: '=', action: 'zoomIn' },
  { hotkey: '-', action: 'zoomOut' },
  { hotkey: '_', action: 'zoomOut' },
  { hotkey: 'Shift+Z', action: 'fit' },
  { hotkey: 'ArrowLeft', action: 'stepBack' },
  { hotkey: 'ArrowRight', action: 'stepForward' },
  { hotkey: 'Escape', action: 'cancel' },
]

export const keyAction = (event: KeyboardEvent, platform?: HotkeyPlatform) =>
  TIMELINE_HOTKEYS.find((key) =>
    matchesKeyboardEvent(event, key.hotkey, platform)
  )?.action
