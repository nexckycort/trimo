import { expect } from 'bun:test'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditor,
  project,
  until,
} from './support/app'

const fixture = `${media}/trimo-e2e-a.mp4`

flow('tools win over playback keys and each press runs once', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    fixture
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported one clip')
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit' }).click()
  const duplicate = tools.getByRole('button', { name: 'Duplicate' })
  expect(await duplicate.getAttribute('aria-keyshortcuts')).toBe('D')

  await page.keyboard.down('d')
  await page.keyboard.down('d')
  await page.keyboard.down('d')
  await page.keyboard.up('d')
  await expectProject(page, (p) => p.clips.length === 2, 'holding D')
  await page.waitForTimeout(300)
  expect((await project(page)).clips.length).toBe(2)

  await movePlayhead(page, 1_000_000)
  await page.keyboard.press('f')
  await expectProject(page, (p) => p.clips.length > 2, 'F freezes the frame')
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull()

  const frozen = (await project(page)).clips.length
  await page.evaluate(() => {
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
  })
  await page.keyboard.press('Control+z')
  expect((await project(page)).clips.length).toBe(frozen)
  await page.evaluate(() => document.activeElement?.remove())
  await page.keyboard.press('Control+z')
  await expectProject(page, (p) => p.clips.length === 2, 'undo')
  await page.keyboard.press('Control+y')
  await expectProject(page, (p) => p.clips.length === frozen, 'redo')

  for (let step = 0; step < 4; step++) await page.keyboard.press('Escape')
  await tools
    .getByRole('button', { name: 'Back', exact: true })
    .waitFor({ state: 'hidden' })

  const rate = () => page.evaluate(() => window.trimo.playbackRate())
  const stopped = await rate()
  await movePlayhead(page, 0)
  await page
    .getByRole('region', { name: 'Preview' })
    .getByRole('button', { name: 'Play', exact: true })
    .focus()
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await page.keyboard.press('k')
  await until(rate, (value) => value === stopped, 'K stops playback')
})
