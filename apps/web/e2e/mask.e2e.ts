import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  movePlayhead,
  openEditor,
  project,
} from './support/app'

const dragHandle = async (
  page: Page,
  name: string,
  by: { x: number; y: number }
) => {
  const box = await page.getByTestId(`mask-${name}`).boundingBox()
  if (!box) throw new Error(`no ${name} handle`)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + by.x, y + by.y, { steps: 6 })
}

flow('a mask on a clip is placed with its handles', async (page) => {
  await openEditor(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  const area = page.getByRole('application', { name: /^Mask/ })
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`]
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await page.keyboard.press('Escape')

  const initial = JSON.stringify((await project(page)).background)
  await tools.getByRole('button', { name: 'Background', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Pink' }).click()
  await expectProject(
    page,
    (p) =>
      p.background.kind === 'color' && JSON.stringify(p.background) !== initial,
    'Background picks a color'
  )

  await page.keyboard.press('Escape')
  await movePlayhead(page, 200_000)
  await page.keyboard.press('e')
  await page.keyboard.press('m')
  await inspector.getByRole('radio', { name: 'Circle' }).click()
  await area.waitFor()
  await expectProject(
    page,
    (p) => p.clips[0]?.mask?.shape === 'circle',
    'the clip has a mask'
  )

  const paths = await area
    .locator('path')
    .evaluateAll((all) => all.map((path) => path.getAttribute('d')))
  expect(new Set(paths).size).toBe(5)

  const before = await history(page)
  await dragHandle(page, 'width', { x: 30, y: 0 })
  expect((await project(page)).clips[0]?.mask?.width).toBeUndefined()
  expect(
    await inspector
      .getByRole('slider', { name: 'Width' })
      .getAttribute('aria-valuetext')
  ).not.toBe('100%')
  await page.mouse.up()
  await expectProject(
    page,
    (p) => (p.clips[0]?.mask?.width ?? 1) > 1,
    'the width handle widens the mask'
  )
  expect((await history(page)).steps).toBe(before.steps + 1)

  await dragHandle(page, 'feather', { x: 0, y: 20 })
  await page.mouse.up()
  await expectProject(
    page,
    (p) => (p.clips[0]?.mask?.feather ?? 0) > 0.2,
    'the feather handle softens the edge'
  )

  const box = (await area.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, {
    steps: 6,
  })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect((await project(page)).clips[0]?.mask?.x).toBeUndefined()

  await area.press('Shift+ArrowRight')
  await expectProject(
    page,
    (p) => (p.clips[0]?.mask?.x ?? 0.5) > 0.5,
    'the arrow keys move the mask'
  )
  await inspector.getByRole('button', { name: 'Reset' }).click()
  await expectProject(
    page,
    (p) =>
      p.clips[0]?.mask?.x === undefined &&
      p.clips[0]?.mask?.width === undefined &&
      p.clips[0]?.mask?.shape === 'circle',
    'Reset puts the mask back in its place'
  )

  await inspector.getByRole('radio', { name: 'Line' }).click()
  await page.getByTestId('mask-width').waitFor({ state: 'hidden' })
  await inspector.getByRole('slider', { name: 'Rotation' }).press('End')
  await expectProject(
    page,
    (p) =>
      p.clips[0]?.mask?.shape === 'linear' && p.clips[0].mask.rotation === 180,
    'a line turns with its slider'
  )

  await tools.getByRole('button', { name: 'Split' }).click()
  await expectProject(page, (p) => p.clips.length === 2, 'split the clip')
  await inspector.getByRole('radio', { name: 'None' }).click()
  await area.waitFor({ state: 'detached' })
  await expectProject(
    page,
    (p) => p.clips.filter((clip) => clip.mask).length === 1,
    'only the open clip loses its mask'
  )
  await inspector.getByRole('radio', { name: 'Heart' }).click()
  await inspector.getByRole('button', { name: 'Apply to all' }).click()
  await expectProject(
    page,
    (p) => p.clips.every((clip) => clip.mask?.shape === 'heart'),
    'Apply to all copies the mask to every clip'
  )
})
