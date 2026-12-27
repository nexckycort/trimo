import { expect } from 'bun:test'
import type { Page } from 'playwright'
import {
  openEditorWith,
  choose,
  expectProject,
  flow,
  gpuFlow,
  holdMediaJobs,
  media,
} from './support/app'
import { exportedFile, withoutPickers } from './support/export'
import { videoFrame, changedPixels } from './support/frames'

const addLogoOverlay = async (page: Page) => {
  await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await choose(
    page,
    () =>
      page
        .getByRole('region', { name: 'Tools' })
        .getByRole('button', { name: 'Overlay', exact: true })
        .click(),
    `${media}/trimo-e2e-logo.png`
  )
  await expectProject(page, (p) => p.overlays.length === 1, 'added an overlay')
}

flow(
  'cutout offers itself, cancels and reports a photo without a person',
  async (page) => {
    await addLogoOverlay(page)
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    const release = await holdMediaJobs(page)
    await page.keyboard.press('x')
    const progress = inspector.getByRole('progressbar', {
      name: 'Finding the person…',
    })
    await progress.waitFor()
    await inspector.getByRole('button', { name: 'Cancel' }).click()
    const toggle = inspector.getByRole('switch', { name: 'Remove background' })
    await toggle.waitFor()
    await release()
    expect(await toggle.isChecked()).toBe(false)
    console.log('ok: opening Cutout starts it and Cancel stops it')

    await toggle.click()
    await page.getByText('No person found').waitFor({ timeout: 60_000 })
    await toggle.waitFor()
    await expectProject(
      page,
      (p) => p.overlays[0]?.cutout === undefined,
      'a failed cutout leaves the overlay untouched'
    )
  },
  { timeoutMs: 120_000 }
)

await gpuFlow(
  'a cut-out overlay is composited in the preview and exported',
  async (page) => {
    await withoutPickers(page)
    await addLogoOverlay(page)
    const box = page.getByTestId('transform-box')
    await box.waitFor()
    const halves = async () => {
      const area = (await box.boundingBox())!
      const shot = async (x: number) =>
        page.screenshot({
          clip: {
            x: area.x + area.width * x,
            y: area.y + area.height * 0.4,
            width: area.width * 0.2,
            height: area.height * 0.2,
          },
        })
      return { left: await shot(0.05), right: await shot(0.75) }
    }
    await page.waitForTimeout(1_000)
    const before = await halves()

    await page.evaluate(async () => {
      const present = window.trimo.editorStore.state.history.present
      const overlay = present.overlays[0]!
      const canvas = new OffscreenCanvas(256, 256)
      const pixels = new ImageData(256, 256)
      pixels.data.forEach((_, index) => {
        const left = Math.floor(index / 4) % 256 < 128
        pixels.data[index] = left || index % 4 === 3 ? 255 : 0
      })
      canvas.getContext('2d')!.putImageData(pixels, 0, 0)
      const id = `matte-${overlay.assetId}-0-0`
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('media', { create: true })
      const writable = await (
        await folder.getFileHandle(`${id}.png`, { create: true })
      ).createWritable()
      await writable.write(await canvas.convertToBlob({ type: 'image/png' }))
      await writable.close()
      window.trimo.edit((project) => ({
        ...project,
        overlays: project.overlays.map((item) =>
          item.id === overlay.id
            ? { ...item, cutout: { matteAssetId: id, inUs: 0, outUs: 0 } }
            : item
        ),
        assets: {
          ...project.assets,
          [id]: {
            id,
            uri: `media/${id}.png`,
            kind: 'image',
            durationUs: 0,
            width: 256,
            height: 256,
          },
        },
      }))
    })
    await page.waitForTimeout(1_000)
    const after = await halves()
    expect(after.left.equals(before.left)).toBe(true)
    expect(after.right.equals(before.right)).toBe(false)
    console.log('ok: the matte keeps the left half and removes the right')

    const frame = async () =>
      videoFrame(page, await (await exportedFile(page)).path(), 0.5)
    const masked = await frame()
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.overlays.length === 1 && !p.overlays[0]?.cutout,
      'undo removes only the matte'
    )
    const full = await frame()
    const left = await changedPixels(page, full, masked, 'left')
    const right = await changedPixels(page, full, masked, 'right')
    expect(right).toBeGreaterThan(200)
    expect(left).toBeLessThan(right / 10)
    console.log('ok: export reads the matte')
  },
  { timeoutMs: 180_000 }
)
