import {
  formatCube,
  hslCube,
  type HslRecipe,
  hslRecipeHeader,
} from '@trimo/core'

self.addEventListener(
  'message',
  ({ data }: MessageEvent<{ id: number; recipe: HslRecipe }>) => {
    const file = new Blob(
      [hslRecipeHeader(data.recipe), '\n', formatCube(hslCube(data.recipe))],
      {
        type: 'text/plain',
      }
    )
    self.postMessage({ id: data.id, file }, [])
  }
)
