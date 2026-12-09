import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  flow,
  history,
  media,
  movePlayhead,
  openEditor,
  until,
} from './support/app'

const fixture = `${media}/trimo-e2e-a.mp4`

const clips = (page: Page) =>
  page.evaluate(() => {
    const project = window.trimo.editorStore.state.history.present
    return project.clips.map((clip) => ({
      kind: project.assets[clip.assetId]?.kind,
      speed: clip.speed,
      assetId: clip.assetId,
      inUs: clip.inUs,
      volume: clip.volume,
      durationUs: clip.outUs - clip.inUs,
    }))
  })

const expectClips = (
  page: Page,
  check: (list: Awaited<ReturnType<typeof clips>>) => unknown,
  what: string
) => until(() => clips(page), check, what)

flow('clip tools edit, undo and keep shortcuts out of inputs', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    fixture
  )
  await expectClips(page, (list) => list.length === 1, 'imported one clip')

  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit' }).click()
  await tools.getByRole('button', { name: 'Speed' }).click()
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  const thumb = inspector.getByRole('slider', { name: 'Speed' })
  await inspector.getByRole('radio', { name: '2×' }).click()
  await expectClips(page, (list) => list[0]?.speed === 2, 'Speed 2×')

  await page.keyboard.press('Control+z')
  await expectClips(page, (list) => list[0]?.speed === 1, 'undo')

  await thumb.press('Home')
  await expectClips(
    page,
    (list) => list[0]?.speed === 0.1,
    'keyboard commits minimum speed'
  )
  expect((await history(page)).drafting).toBe(false)
  await page.keyboard.press('Escape')
  await tools.getByRole('button', { name: 'Speed' }).click()
  expect(await thumb.getAttribute('aria-valuetext')).toBe('0.1×')
  await page.keyboard.press('Control+z')
  await expectClips(page, (list) => list[0]?.speed === 1, 'undid keyboard edit')

  await movePlayhead(page, 1_000_000)
  await page.keyboard.press('s')
  await expectClips(
    page,
    (list) => list.length === 2 && list[0]?.durationUs === 1_000_000,
    'Split via S'
  )

  const box = (await thumb.boundingBox())!
  const before = await history(page)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 6 })
  expect(await history(page)).toEqual({ ...before, drafting: true })
  expect((await clips(page))[0]?.speed).toBe(1)
  await page.mouse.move(box.x + 60, box.y - 50)
  await page.mouse.up()
  const after = await history(page)
  expect(after).toEqual({ ...before, steps: before.steps + 1 })
  console.log('ok: slider previews live and commits once on release outside')

  const nextBox = (await thumb.boundingBox())!
  await page.mouse.move(
    nextBox.x + nextBox.width / 2,
    nextBox.y + nextBox.height / 2
  )
  await page.mouse.down()
  await page.mouse.move(nextBox.x - 60, nextBox.y + nextBox.height / 2, {
    steps: 6,
  })
  expect((await history(page)).drafting).toBe(true)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  const escaped = await history(page)
  expect(escaped).toEqual(after)
  expect(await thumb.count()).toBe(0)
  console.log('ok: Escape cancels the drag and closes the Inspector')

  await page.evaluate(() => {
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
  })
  await page.keyboard.press('Delete')
  await page.evaluate(() => {
    document.activeElement?.remove()
    const dialog = document.createElement('dialog')
    document.body.append(dialog)
    dialog.show()
  })
  await page.keyboard.press('Delete')
  expect((await history(page)).steps).toBe(escaped.steps)
  await page.evaluate(() => document.querySelector('dialog')?.remove())
  console.log('ok: inputs and dialogs suppress editor shortcuts')

  await movePlayhead(page, 2_000_000)
  await page.keyboard.press('f')
  await expectClips(
    page,
    (list) => list.some((clip) => clip.kind === 'image'),
    'Freeze frame via F'
  )
  const beforeDuplicate = (await clips(page)).length
  await page.keyboard.press('d')
  await expectClips(
    page,
    (list) => list.length === beforeDuplicate + 1,
    'Duplicate via D'
  )

  const beforeReplace = (await clips(page))[0]!
  const playbackUs = Math.round(beforeReplace.durationUs / beforeReplace.speed)
  await choose(
    page,
    () => tools.getByRole('button', { name: 'Replace' }).click(),
    fixture
  )
  await expectClips(
    page,
    (list) =>
      list[0] !== undefined &&
      list[0].assetId !== beforeReplace.assetId &&
      list[0].inUs === 0 &&
      Math.round(list[0].durationUs / list[0].speed) === playbackUs,
    'Replace through the picker'
  )
  await tools.getByRole('button', { name: 'Volume' }).click()
  await inspector.getByRole('slider', { name: 'Clip volume' }).press('Home')
  await expectClips(
    page,
    (list) => list[0]?.volume === 0,
    'Volume clamps to zero'
  )
  await tools.getByRole('button', { name: 'Fade', exact: true }).click()
  const maximum = Number(
    await inspector
      .getByRole('slider', { name: 'Fade in' })
      .getAttribute('aria-valuemax')
  )
  expect(Math.round(maximum * 1_000_000)).toBe(playbackUs)
  console.log('ok: Fade is bounded by playback duration')
})
