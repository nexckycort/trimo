import {
  gradeHsl,
  HSL_BANDS,
  type HslBand,
  hslBandChanged,
  type HslRecipe,
  hslRecipeHeader,
  STORED_LUT_SIZE,
} from '@trimo/core'

const LAST = STORED_LUT_SIZE - 1

export const hslPlaneText = (recipe: HslRecipe, b: number) =>
  Array.from({ length: STORED_LUT_SIZE ** 2 }, (_, index) =>
    gradeHsl(
      recipe,
      (index % STORED_LUT_SIZE) / LAST,
      Math.floor(index / STORED_LUT_SIZE) / LAST,
      b / LAST
    )
      .map((value) => Math.fround(value).toFixed(5))
      .join(' ')
      .concat('\n')
  ).join('')

export const bakeHslCube = (recipe: HslRecipe, isStale: () => boolean) =>
  bakePlanes(
    recipe,
    isStale,
    [`${hslRecipeHeader(recipe)}\nLUT_3D_SIZE ${STORED_LUT_SIZE}\n`],
    0
  )

const bakePlanes = async (
  recipe: HslRecipe,
  isStale: () => boolean,
  text: string[],
  b: number
): Promise<string | null> => {
  if (isStale()) return null
  if (b === STORED_LUT_SIZE) return text.join('')
  text.push(hslPlaneText(recipe, b))
  await new Promise((resolve) => setTimeout(resolve, 0))
  return bakePlanes(recipe, isStale, text, b + 1)
}

export const hslLutName = (
  recipe: HslRecipe,
  labels: Record<HslBand, string>
) =>
  `HSL · ${HSL_BANDS.filter((band) => hslBandChanged(recipe[band.id]))
    .map((band) => labels[band.id])
    .join(' + ')}`.slice(0, 40)
