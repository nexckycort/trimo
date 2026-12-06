export const TEXT_COLORS = [
  { key: 'white', hex: '#ffffff' },
  { key: 'black', hex: '#000000' },
  { key: 'yellow', hex: '#ffd60a' },
  { key: 'red', hex: '#ff453a' },
  { key: 'blue', hex: '#0a84ff' },
] as const

export const contrastStroke = (color: string) =>
  color === '#000000' ? '#ffffff' : '#000000'
