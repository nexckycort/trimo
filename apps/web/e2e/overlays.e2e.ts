import { expect } from 'bun:test'
import {
  choose,
  expectProject,
  flow,
  history,
  media,
  openEditorWith,
} from './support/app'

flow(
  'overlay imports mixed media at one position in a single undo step',
  async (page) => {
    await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
    await expectProject(
      page,
      (p) => p.clips.length === 1,
      'imported the main video'
    )
    const before = await history(page)
    const tools = page.getByRole('region', { name: 'Tools' })
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Overlay', exact: true }).click(),
      [`${media}/trimo-e2e-logo.png`, `${media}/trimo-e2e-b.mp4`]
    )
    await expectProject(
      page,
      (p) =>
        p.overlays.length === 2 &&
        p.overlays[0]?.startUs === p.overlays[1]?.startUs &&
        p.overlays.map((o) => p.assets[o.assetId]?.kind).join(',') ===
          'image,video',
      'stacked both overlays'
    )
    expect((await history(page)).steps).toBe(before.steps + 1)
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.overlays.length === 0,
      'undid the entire selection'
    )
  }
)
