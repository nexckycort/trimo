import type { Screen } from 'e2e'
import { pickSeededMany, SEEDED } from './app.ts'

export const fillGalleryTemplate = async (screen: Screen) => {
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', /^More options for /).tap()
  await screen.getByRole('menuitem', 'Save as template').tap()
  await screen.getByText('Templates', { exact: true }).first().tap()
  await screen.getByRole('tab', 'My templates').tap()
  const template = screen.getByRole('button', /^Template · /)
  await template.tap()
  await pickSeededMany(screen, [SEEDED.b, SEEDED.a])
  return template
}
