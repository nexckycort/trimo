import type { Palette } from '@trimo/theme'

export const cssVariables = (palette: Palette): Record<string, string> => ({
  ...Object.fromEntries(
    Object.entries(palette).map(([token, color]) => [
      `--${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
      color,
    ])
  ),
  '--card-foreground': palette.foreground,
  '--popover-foreground': palette.foreground,
  '--secondary': palette.muted,
  '--secondary-foreground': palette.foreground,
  '--accent': palette.muted,
  '--accent-foreground': palette.foreground,
  '--input': palette.border,
  '--ring': palette.primary,
})
