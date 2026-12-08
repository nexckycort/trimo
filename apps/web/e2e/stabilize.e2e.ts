import { expect } from 'bun:test'
import {
  choose,
  expectProject,
  flow,
  media,
  openEditor,
  project,
  until,
} from './support/app'

const shakyTrack = {
  version: 2,
  width: 320,
  height: 180,
  timesUs: Array.from({ length: 40 }, (_, index) => index * 33_333),
  dx: Array.from({ length: 40 }, (_, index) =>
    index === 0 ? 0 : index % 2 ? 0.01 : -0.01
  ),
  dy: Array.from({ length: 40 }, () => 0),
  rotation: Array.from({ length: 40 }, () => 0),
  scale: Array.from({ length: 40 }, () => 1),
  confidence: Array.from({ length: 40 }, () => 1),
  cut: Array.from({ length: 40 }, () => false),
}

flow(
  'a stabilized clip waits for the user, and a motion track turns it ready',
  async (page) => {
    await openEditor(page)
    await choose(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await page.keyboard.press('e')
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Split' }).waitFor()
    expect(await tools.getByRole('button', { name: 'Stabilize' }).count()).toBe(
      0
    )
    console.log('ok: Stabilize stays hidden without an analyzer')

    const assetId = (await project(page)).clips[0]?.assetId ?? ''
    await page.evaluate(() =>
      window.trimo.edit((current) => ({
        ...current,
        clips: current.clips.map((clip) => ({
          ...clip,
          stabilize: { strength: 0.6 },
        })),
      }))
    )
    await until(
      () =>
        page.evaluate(
          (id) => window.trimo.stabilizationStore.state.unanalyzed.includes(id),
          assetId
        ),
      (waiting) => waiting,
      'the clip waits for the user to ask for an analysis'
    )
    console.log('ok: nothing is analyzed until the user asks')

    await page.evaluate(
      async ({ name, track }) => {
        const root = await navigator.storage.getDirectory()
        const folder = await root.getDirectoryHandle('proxies', {
          create: true,
        })
        const file = await folder.getFileHandle(name, { create: true })
        const writable = await file.createWritable()
        await writable.write(JSON.stringify(track))
        await writable.close()
      },
      { name: `${assetId}.motion2-web1.json`, track: shakyTrack }
    )
    await page.evaluate((id) => window.trimo.analyzeStabilization(id), assetId)

    const key = `${assetId}.stab1-60`
    await until(
      () =>
        page.evaluate(
          (wanted) => window.trimo.stabilizationStore.state.uris[wanted],
          key
        ),
      (uri) => uri === `proxies/${key}.json`,
      'the stabilization file is published'
    )
    const written = await page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('proxies')
      const file = await (await folder.getFileHandle(name)).getFile()
      return JSON.parse(await file.text())
    }, `${key}.json`)
    expect(written.version).toBe(1)
    expect(written.timesUs).toEqual(shakyTrack.timesUs)
    expect(written.zoom).toBeGreaterThan(1)
    console.log('ok: smoothing wrote a stabilization file with a zoom')
  }
)
