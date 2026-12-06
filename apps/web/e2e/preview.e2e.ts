import { expect } from 'bun:test'
import {
  choose,
  expectProject,
  flow,
  history,
  media,
  movePlayhead,
  openEditor,
} from './support/app'

flow('the crop box crops on the preview in one undo step', async (page) => {
  await openEditor(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await movePlayhead(page, 500_000)
  await page.keyboard.press('e')
  await page.keyboard.press('c')
  const cropBox = page.getByTestId('crop-box')
  await cropBox.waitFor()
  await expect(page.getByTestId('transform-box').isHidden()).resolves.toBe(true)

  const box = (await cropBox.boundingBox())!
  const steps = (await history(page)).steps
  const edge = { x: box.x + 2, y: box.y + box.height / 2 }
  await page.mouse.move(edge.x, edge.y)
  await page.mouse.down()
  await page.mouse.move(edge.x + box.width / 4, edge.y, { steps: 8 })
  const during = await history(page)
  expect(during.drafting).toBe(true)
  expect(during.steps).toBe(steps)
  await page.mouse.up()
  await expectProject(
    page,
    (p) => Math.abs((p.clips[0]?.crop.left ?? 0) - 0.25) < 0.02,
    'dragging the left edge crops a quarter of the source'
  )
  const after = await history(page)
  expect(after.steps).toBe(steps + 1)
  expect(after.drafting).toBe(false)
  const cropped = (await cropBox.boundingBox())!
  expect(cropped.width).toBeLessThan(box.width * 0.8)

  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.clips[0]?.crop.left === 0,
    'one undo restores the whole drag'
  )

  await page.keyboard.press('Escape')
  await cropBox.waitFor({ state: 'detached' })
  console.log('ok: closing Crop removes the crop box')
})
