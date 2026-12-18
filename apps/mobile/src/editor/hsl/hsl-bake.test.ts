import { expect, test } from 'bun:test'
import {
  emptyHslRecipe,
  formatCube,
  HSL_PRESETS,
  hslCube,
  hslRecipeHeader,
  readHslRecipe,
} from '@trimo/core'
import { en } from '@trimo/i18n'
import { bakeHslCube, hslLutName } from './hsl-bake'

const expected = (recipe: Parameters<typeof hslCube>[0]) =>
  `${hslRecipeHeader(recipe)}\n${formatCube(hslCube(recipe))}`

test.each(Object.entries(HSL_PRESETS))(
  'the sliced bake of %s matches the core cube byte for byte',
  async (_name, recipe) => {
    expect(await bakeHslCube(recipe, () => false)).toBe(expected(recipe))
  }
)

test('a stale bake stops and returns null', async () => {
  let calls = 0
  const stale = () => ++calls > 3
  expect(await bakeHslCube(HSL_PRESETS.coast, stale)).toBeNull()
  expect(calls).toBeLessThan(10)
})

test('the baked header reads back as the same recipe', async () => {
  const text = await bakeHslCube(HSL_PRESETS.sunset, () => false)
  expect(readHslRecipe(text?.slice(0, 512) ?? '')).toEqual(HSL_PRESETS.sunset)
})

test('the LUT name lists the changed colors and is cut to 40 characters', () => {
  expect(hslLutName(HSL_PRESETS.monoRed, en.hsl.bands)).toBe(
    'HSL · Orange + Yellow + Green + Cyan + B'
  )
  expect(
    hslLutName(
      {
        ...emptyHslRecipe(),
        red: { hue: 1, saturation: 0, lightness: 0 },
        blue: { hue: 0, saturation: 1, lightness: 0 },
      },
      en.hsl.bands
    )
  ).toBe('HSL · Red + Blue')
})
