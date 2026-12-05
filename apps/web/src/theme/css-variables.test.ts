import { describe, expect, test } from 'bun:test'
import { themes } from '@trimo/theme'
import { cssVariables } from './css-variables'

const SHADCN_VARIABLES = [
  '--background',
  '--foreground',
  '--card',
  '--card-foreground',
  '--popover',
  '--popover-foreground',
  '--primary',
  '--primary-foreground',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--muted-foreground',
  '--accent',
  '--accent-foreground',
  '--destructive',
  '--border',
  '--input',
  '--ring',
]

describe('cssVariables', () => {
  test('defines every variable shadcn/ui reads, in both themes', () => {
    Object.values(themes).forEach((palette) =>
      expect(Object.keys(cssVariables(palette))).toEqual(
        expect.arrayContaining(SHADCN_VARIABLES)
      )
    )
  })

  test('turns each palette token into a kebab-case variable', () => {
    const variables = cssVariables(themes.dark)
    expect(variables['--muted-foreground']).toBe(themes.dark.mutedForeground)
    expect(variables['--audio-lane']).toBe(themes.dark.audioLane)
  })

  test('takes every color from the palette', () => {
    const colors = new Set(Object.values(themes.light))
    expect(
      Object.values(cssVariables(themes.light)).every((color) =>
        colors.has(color)
      )
    ).toBe(true)
  })
})
