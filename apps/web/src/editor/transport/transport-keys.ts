export type TransportAction =
  | 'toggle'
  | 'j'
  | 'k'
  | 'l'
  | 'start'
  | 'end'
  | 'stepBack'
  | 'stepForward'
  | 'fullscreen'

type Key = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
  repeat: boolean
}

export const transportAction = (event: Key): TransportAction | null => {
  const key = event.key.toLowerCase()
  if (event.altKey || event.ctrlKey || event.metaKey) return null
  if (key === ' ') return event.repeat ? null : 'toggle'
  if (key === 'j' || key === 'k' || key === 'l')
    return event.repeat || event.shiftKey ? null : key
  if (key === 'f') return event.repeat || event.shiftKey ? null : 'fullscreen'
  if (key === 'home') return 'start'
  if (key === 'end') return 'end'
  if (key === 'arrowleft') return 'stepBack'
  if (key === 'arrowright') return 'stepForward'
  return null
}
