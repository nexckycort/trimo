import { expect, test } from 'bun:test'
import { emptyBrandKit } from './brand-kit.ts'
import { defaultBrandLibrary } from './brand-library.ts'
import {
  forgetBrandFont,
  hslLutName,
  liveMask,
  maskOf,
  placeMask,
  prepareLut,
} from './editor-look.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { emptyHslRecipe } from './hsl.ts'
import { setMask } from './look.ts'
import { DEFAULT_MASK, MASK_PLACEMENT } from './mask.ts'

test('placing a mask preserves its other settings and requires an existing mask', () => {
  const project = projectWith(videoAsset('v', 1_000_000))
  const target = { kind: 'clip', id: 'clip-v' } as const
  expect(placeMask(project, target, { x: 0.2 })).toBe(project)
  expect(liveMask(DEFAULT_MASK)).toEqual({
    ...MASK_PLACEMENT,
    feather: DEFAULT_MASK.feather,
  })
  const masked = setMask(project, target, DEFAULT_MASK)
  const placed = placeMask(masked, target, { x: 0.2 })
  expect(maskOf(placed, target)).toMatchObject({ ...DEFAULT_MASK, x: 0.2 })
  expect(placeMask(placed, target, { x: 0.2 })).toBe(placed)
})

test('imported LUTs use the title or file stem and cap names at 40 characters', () => {
  const source = 'LUT_3D_SIZE 2\n' + '0 0 0\n'.repeat(8)
  expect(prepareLut('', 'empty.cube')).toBeNull()
  expect(prepareLut(source, 'Look.CUBE')).toMatchObject({
    name: 'Look',
    lut: { size: 2 },
  })
  const title = 'A'.repeat(45)
  expect(prepareLut(`TITLE "${title}"\n${source}`, 'Look.cube')?.name).toBe(
    title.slice(0, 40)
  )
})

test('HSL names include changed bands in palette order', () => {
  const recipe = emptyHslRecipe()
  recipe.blue = { ...recipe.blue, hue: 10 }
  recipe.red = { ...recipe.red, saturation: 1 }
  expect(
    hslLutName(recipe, {
      red: 'Rojo',
      orange: '',
      yellow: '',
      green: '',
      cyan: '',
      blue: 'Azul',
      purple: '',
      magenta: '',
    })
  ).toBe('HSL · Rojo + Azul')
})

test('forgetting a font updates every matching kit and preserves unaffected references', () => {
  const first = { ...emptyBrandKit('a', 'A'), fonts: ['one', 'two'] }
  const second = emptyBrandKit('b', 'B')
  const third = { ...emptyBrandKit('c', 'C'), fonts: ['one'] }
  const library = {
    ...defaultBrandLibrary('a', 'A'),
    kits: [first, second, third],
  }
  expect(forgetBrandFont(library, 'missing')).toBe(library)
  const next = forgetBrandFont(library, 'one')
  expect(next.kits.map((kit) => kit.fonts)).toEqual([['two'], [], []])
  expect(next.kits[1]).toBe(second)
})
