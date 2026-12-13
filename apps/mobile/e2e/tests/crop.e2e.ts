import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box, createProject, freshApp } from './support/app.ts'
import { dragWithoutFling, openTool, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('the crop panel sets each edge with a slider and undo steps over the drag', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.crop'))
  for (const edge of ['Left', 'Right', 'Top', 'Bottom'])
    await expect(
      screen.getByRole('slider', new RegExp(`^${edge}, 0%`))
    ).toBeVisible()

  const bottom = await box(screen.getByRole('slider', /^Bottom/))
  const reset = await box(screen.getByRole('button', 'Reset'))
  expect(bottom.y + bottom.height).toBeLessThanOrEqual(reset.y)

  const left = await box(screen.getByRole('slider', /^Left/))
  const y = Math.round(left.y + left.height / 2)
  dragWithoutFling(
    device,
    { x: Math.round(left.x + 4), y },
    { x: Math.round(left.x + left.width / 2), y }
  )
  await expect(screen.getByRole('slider', /^Left, [1-9]\d*%/)).toBeVisible()
  await expect(screen.getByRole('slider', /^Right, 0%/)).toBeVisible()
  await expect(screen.getByRole('button', 'Reset')).toBeEnabled()

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByRole('slider', /^Left, 0%/)).toBeVisible()
  await expect(screen.getByRole('button', 'Reset')).toBeDisabled()
})
