import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  holdMediaJobs,
  media,
  openEditor,
  until,
} from './support/app'

const reversedFile = (page: Page) =>
  page.evaluate(async () => {
    const project = window.trimo.editorStore.state.history.present
    const reversed = project.clips[0]?.reversed
    const asset = reversed && project.assets[reversed.assetId]
    if (!asset) return null
    const root = await navigator.storage.getDirectory()
    const folder = await root.getDirectoryHandle('media')
    const name = asset.uri.slice('media/'.length)
    const file = await (await folder.getFileHandle(name)).getFile()
    return { name, size: file.size, lastModified: file.lastModified }
  })

flow(
  'reverse makes a reversed file, cancels, undoes and reuses it',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Edit' }).click()
    const reverse = tools.getByRole('button', { name: 'Reverse' })

    const steps = await page.evaluate(
      () => window.trimo.editorStore.state.history.past.length
    )
    const release = await holdMediaJobs(page)
    await reverse.click()
    const toast = page.getByText(/Reversing the clip/)
    await toast.waitFor()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await toast.waitFor({ state: 'hidden' })
    await release()
    expect(
      await page.evaluate(
        () => window.trimo.editorStore.state.history.past.length
      )
    ).toBe(steps)
    console.log('ok: Cancel stops the reverse without an edit')

    await reverse.click()
    await expectProject(
      page,
      (p) => p.clips[0]?.reversed !== null,
      'the clip plays the reversed file',
      60_000
    )
    const made = await reversedFile(page)
    expect(made?.size).toBeGreaterThan(0)
    const project = await page.evaluate(
      () => window.trimo.editorStore.state.history.present
    )
    const clip = project.clips[0]!
    expect(clip.reversed).toEqual({
      assetId: made!.name.replace('.mp4', ''),
      inUs: clip.inUs,
      outUs: clip.outUs,
    })

    await page.keyboard.press('Control+z')
    await expectProject(page, (p) => p.clips[0]?.reversed === null, 'undo')
    await page.keyboard.press('Control+Shift+z')
    await expectProject(page, (p) => p.clips[0]?.reversed !== null, 'redo')

    await reverse.click()
    await expectProject(
      page,
      (p) => p.clips[0]?.reversed === null,
      'Reverse again plays forward'
    )
    await reverse.click()
    await expectProject(
      page,
      (p) => p.clips[0]?.reversed !== null,
      'reversing again reuses the file'
    )
    expect((await reversedFile(page))?.lastModified).toBe(made!.lastModified)

    await until(
      () =>
        page.evaluate(async () => {
          const present = window.trimo.editorStore.state.history.present
          const loaded = await window.trimo.loadProject(present.id)
          return loaded._tag === 'Ok'
            ? loaded.project.clips[0]?.reversed?.assetId
            : null
        }),
      (saved) => saved === clip.reversed?.assetId,
      'the reversed clip is saved'
    )
    await page.reload()
    await page.waitForFunction(() => 'trimo' in window)
    await expectProject(
      page,
      (p) => p.clips[0]?.reversed?.assetId === clip.reversed?.assetId,
      'the reversed clip survives a reload'
    )
  },
  { timeoutMs: 120_000 }
)
