import { layoutClips, projectDurationUs } from '@trimo/core'
import { TRACK_TOP } from '../src/editor/timeline/metrics'
import { fitView, usToX } from '../src/editor/timeline/view'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  project,
} from './support/app'

flow('each imported clip gets a timeline thumbnail', async (page) => {
  await openEditor(page)
  const source = Buffer.from(
    await Bun.file(`${media}/trimo-e2e-a.mp4`).arrayBuffer()
  )
  const videos = Array.from({ length: 6 }, (_, index) => ({
    name: `clip-${index}.mp4`,
    mimeType: 'video/mp4',
    buffer: source,
  }))
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    videos
  )
  await expectProject(
    page,
    (current) => current.clips.length === videos.length,
    'six imported clips'
  )
  const currentProject = await project(page)
  const timeline = page.locator('canvas[aria-label="Timeline"]')
  await timeline.press('Shift+Z')
  const width = (await timeline.boundingBox())!.width
  const view = fitView(
    width,
    projectDurationUs(currentProject),
    currentProject.canvas.fps
  )
  const centers = layoutClips(currentProject.clips).map((clip) =>
    Math.round(usToX((clip.startUs + clip.endUs) / 2, view))
  )
  await page.waitForFunction(
    ({ sampleCenters, top }) => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        'canvas[aria-label="Timeline"]'
      )!
      const sample = new OffscreenCanvas(12, 12)
      const context = sample.getContext('2d', { willReadFrequently: true })!
      const scale = canvas.width / canvas.clientWidth
      return sampleCenters.every((x) => {
        context.drawImage(
          canvas,
          (x - 30) * scale,
          top * scale,
          60 * scale,
          12 * scale,
          0,
          0,
          12,
          12
        )
        const pixels = context.getImageData(0, 0, 12, 12).data
        return pixels.some(
          (value, index) => Math.abs(value - (pixels[index % 4] ?? value)) > 8
        )
      })
    },
    { sampleCenters: centers, top: TRACK_TOP + 4 },
    { timeout: 15_000 }
  )
})
