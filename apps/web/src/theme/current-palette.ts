import { themes } from '@trimo/theme'

export const currentPalette = () =>
  themes[document.documentElement.classList.contains('dark') ? 'dark' : 'light']
