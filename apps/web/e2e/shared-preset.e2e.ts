import { expect } from 'bun:test'
import { encodeSharedPreset, NEUTRAL_ADJUSTMENTS } from '@trimo/core'
import { flow, openApp } from './support/app'

const code =
  encodeSharedPreset({
    name: 'Matte',
    filter: 'mono',
    filterIntensity: 0.5,
    lut: null,
    adjust: { ...NEUTRAL_ADJUSTMENTS, fade: 0.3 },
  }) ?? ''

flow(
  'a shared filter link adds the preset and names a repeat',
  async (page) => {
    await openApp(page, `/f?d=${code}`)
    await page.getByText('Add “Matte” to your presets?').waitFor()
    await page.getByRole('button', { name: 'Add to presets' }).click()
    await page.getByText('“Matte” was added to presets').waitFor()
    await page.getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'New project' }).waitFor()
    expect(new URL(page.url()).pathname).toBe('/')

    await openApp(page, `/f#${code}`)
    await page.getByRole('button', { name: 'Add to presets' }).click()
    await page.getByText('“Matte (2)” was added to presets').waitFor()
  }
)

flow('an invalid shared filter link says so and closes', async (page) => {
  await openApp(page, '/f?d=not-a-filter')
  await page
    .getByText("This filter link isn't valid or is incomplete.")
    .waitFor()
  expect(
    await page.getByRole('button', { name: 'Add to presets' }).count()
  ).toBe(0)
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'New project' }).waitFor()
})
