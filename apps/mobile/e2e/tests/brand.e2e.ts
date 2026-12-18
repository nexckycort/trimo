import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import {
  createProject,
  freshApp,
  pickSeededMany,
  SEEDED,
  tapOnceSettled,
} from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await screen.getByRole('tab', 'Brand').tap()
})

test('a color is added to the brand kit', async ({ device, screen }) => {
  await screen.getByRole('button', 'Colors, 0 colors').tap()
  await screen.getByRole('button', 'Add color').tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(
    screen.getByRole('button', /^Rename #[0-9A-F]{6}$/)
  ).toBeVisible()
  await device.back()
  await expect(screen.getByRole('button', 'Colors, 1 color')).toBeVisible()
})

test('a kit logo is placed in a project as an overlay', async ({ screen }) => {
  await screen.scrollUntilVisible(screen.getByRole('button', 'Logos, 0 logos'))
  await screen.swipe({ direction: 'down' })
  await screen.getByRole('button', 'Logos, 0 logos').tap()
  await screen.getByText('From gallery').tap()
  await pickSeededMany(screen, [SEEDED.logo])
  await tapOnceSettled(screen.getByRole('button', 'Back'))
  await expect(screen.getByRole('button', 'Logos, 1 logo')).toBeVisible()
  await screen.getByRole('tab', 'Videos').tap()
  await createProject(screen)
  await screen.getByTestId('tool-text').tap()
  await screen.scrollUntilVisible(screen.getByTestId('tool-text.brand'))
  await screen.getByTestId('tool-text.brand').tap()
  await screen.getByRole('button', 'Logos').last().tap()
  await expect(screen.getByLabel(/^Overlay\. Drag to move it/)).toBeVisible()
  await expect(screen.getByRole('button', 'Undo')).toBeEnabled()
})
