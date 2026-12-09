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

type Key = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export const keyAction = (event: Key): KeyAction | null => {
  const command = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  if (event.altKey) return null
  if (command && key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (command && key === 'y') return 'redo'
  if (command && event.shiftKey && key === 's') return 'splitForward'
  if (command && key === 'c') return 'copy'
  if (command && key === 'x') return 'cut'
  if (command && key === 'v') return 'paste'
  if (command && key === 'a') return 'selectAll'
  if (command) return null
  if (event.shiftKey && key === 'z') return 'fit'
  if (event.shiftKey && key === 's') return 'splitBack'
  if (key === 's') return 'split'
  if (key === 'backspace' || key === 'delete') return 'delete'
  if (key === '+' || key === '=') return 'zoomIn'
  if (key === '-' || key === '_') return 'zoomOut'
  if (key === 'arrowleft') return 'stepBack'
  if (key === 'arrowright') return 'stepForward'
  if (key === 'escape') return 'cancel'
  return null
}
