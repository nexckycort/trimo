import { expect } from 'bun:test'
import { parseCube } from '@trimo/core'
import {
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  openEditor,
  project,
  toolsHome,
  until,
} from './support/app'

flow(
  'HSL previews a local mix, writes a reusable LUT and restores the recipe',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-logo.png`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'placed the image')
    const tools = page.getByRole('region', { name: 'Tools' })
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    const action = (name: string) =>
      inspector.getByRole('button', { name, exact: true })
    await tools.getByRole('button', { name: 'Filters' }).click()
    await tools.getByRole('button', { name: 'Clip filter' }).click()
    await inspector.getByRole('radio', { name: 'Color', exact: true }).click()
    await inspector.getByRole('radio', { name: 'Warm', exact: true }).click()
    await expectProject(
      page,
      (p) => p.clips[0]?.filter === 'warm',
      'selected Warm'
    )
    await toolsHome(page)
    await tools.getByRole('button', { name: 'Edit', exact: true }).click()
    await tools.getByRole('button', { name: 'HSL', exact: true }).click()
    const before = await history(page)
    await page.route('**/assets/hsl.worker-*.js', (route) => route.abort(), {
      times: 1,
    })
    await action('Sunset').click()
    await inspector.getByText('Could not prepare these colors.').waitFor()
    await action('Coast').click()
    await action('Show before').click()
    expect(await action('Apply HSL').isDisabled()).toBe(true)
    await action('Show after').click()
    expect((await project(page)).clips[0]?.lut).toBeFalsy()
    await inspector.getByRole('radio', { name: 'Blue' }).click()
    const hue = inspector.getByRole('slider', { name: 'Hue' })
    await hue.press('ArrowRight')
    await until(
      () => hue.getAttribute('aria-valuenow'),
      (v) => v === '-26',
      'edited hue on top of preset'
    )
    await action('Apply HSL').click()
    await expectProject(page, (p) => Boolean(p.clips[0]?.lut), 'applied LUT')
    expect((await history(page)).steps).toBe(before.steps + 1)
    const saved = await project(page)
    expect(saved.clips[0]?.filter).toBeFalsy()
    const ref = saved.clips[0]?.lut
    if (!ref) throw new Error('Missing LUT')
    await action('Remove HSL').waitFor()
    expect(
      await inspector.getByRole('radio', { name: 'Blue' }).isChecked()
    ).toBe(true)
    expect(await hue.getAttribute('aria-valuenow')).toBe('-26')
    await hue.press('ArrowRight')
    await action('Apply HSL').click()
    await expectProject(
      page,
      (p) => p.clips[0]?.lut && p.clips[0].lut.lutId !== ref.lutId,
      're-editing created a new LUT'
    )
    const updated = await project(page)
    const next = updated.clips[0]?.lut
    if (!next) throw new Error('Missing replacement LUT')
    expect(Object.keys(updated.luts ?? {})).toEqual([next.lutId])
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.clips[0]?.lut?.lutId === ref.lutId && p.luts?.[ref.lutId],
      'one undo restores the first HSL mix'
    )
    const cube = await page.evaluate(async (id) => {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle('luts')
      const file = await dir.getFileHandle(`${id}.cube`)
      return (await file.getFile()).text()
    }, ref.lutId)
    expect(parseCube(cube)._tag).toBe('Ok')
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.clips[0]?.filter === 'warm' && !p.clips[0].lut,
      'undoing the first mix restores Warm without a LUT'
    )
    await page.keyboard.press('Control+Shift+z')
    await expectProject(
      page,
      (p) => p.clips[0]?.lut?.lutId === ref.lutId,
      'redo restores HSL'
    )
    await action('Remove HSL').click()
    await expectProject(
      page,
      (p) => !p.clips[0]?.lut && p.luts?.[ref.lutId],
      'removed the mix without deleting the LUT'
    )
  }
)
