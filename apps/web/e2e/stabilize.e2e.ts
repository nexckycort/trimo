import { expect } from 'bun:test'
import {
  decodeMotionTrack,
  MOTION_TRACK_VERSION,
  MOTION_SAMPLE_INTERVAL_US,
  STABILIZATION_VERSION,
  stabilizationFileName,
  stabilizationKey,
} from '@trimo/core'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  media,
  movePlayhead,
  openEditor,
  project,
  root,
  until,
} from './support/app'

const SAMPLES = 120

const shakyTrack = {
  version: MOTION_TRACK_VERSION,
  width: 320,
  height: 180,
  timesUs: Array.from({ length: SAMPLES }, (_, index) => index * 33_333),
  dx: Array.from({ length: SAMPLES }, (_, index) =>
    index === 0 ? 0 : index % 2 ? 0.01 : -0.01
  ),
  dy: Array.from({ length: SAMPLES }, () => 0),
  rotation: Array.from({ length: SAMPLES }, () => 0),
  scale: Array.from({ length: SAMPLES }, () => 1),
  confidence: Array.from({ length: SAMPLES }, () => 1),
  cut: Array.from({ length: SAMPLES }, () => false),
}

const motionName = (assetId: string) =>
  `${assetId}.motion${MOTION_TRACK_VERSION}-web3.json`

const stabilizationName = (key: string) => stabilizationFileName(key, 'web3')

const importClip = async (page: Page, beforeAdd?: () => Promise<void>) => {
  await openEditor(page)
  await beforeAdd?.()
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await page.keyboard.press('e')
  return (await project(page)).clips[0]?.assetId ?? ''
}

const openStabilize = async (page: Page, beforeAdd?: () => Promise<void>) => {
  const assetId = await importClip(page, beforeAdd)
  await page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Stabilize' })
    .click()
  return {
    inspector: page.getByRole('complementary', { name: 'Inspector' }),
    assetId,
  }
}

const stabilizeEveryClip = (page: Page) =>
  page.evaluate(() =>
    window.trimo.edit((current) => ({
      ...current,
      clips: current.clips.map((clip) => ({
        ...clip,
        stabilize: { strength: 0.6 },
      })),
    }))
  )

const readProxy = (page: Page, name: string) =>
  page.evaluate(async (file) => {
    const storage = await navigator.storage.getDirectory()
    const folder = await storage.getDirectoryHandle('proxies')
    return (await (await folder.getFileHandle(file)).getFile()).text()
  }, name)

const writeProxy = (page: Page, name: string, text: string) =>
  page.evaluate(
    async (file) => {
      const storage = await navigator.storage.getDirectory()
      const folder = await storage.getDirectoryHandle('proxies', {
        create: true,
      })
      const writable = await (
        await folder.getFileHandle(file.name, { create: true })
      ).createWritable()
      await writable.write(file.text)
      await writable.close()
    },
    { name, text }
  )

const analysisTraces = (page: Page) =>
  page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory()
    const folder = await storage.getDirectoryHandle('proxies', {
      create: true,
    })
    return [
      ...(await Array.fromAsync(folder.keys())).filter((name) =>
        name.includes('.motion')
      ),
      ...Object.keys(window.trimo.motionProgress.state),
    ]
  })

const expectNoAnalysis = async (page: Page, reason: string) => {
  await page.waitForTimeout(1_500)
  expect(await analysisTraces(page)).toEqual([])
  console.log(`ok: ${reason}`)
}

const waitsForUser = (page: Page, assetId: string) =>
  until(
    () =>
      page.evaluate(
        (id) => window.trimo.stabilizationStore.state.unanalyzed.includes(id),
        assetId
      ),
    Boolean,
    'the clip waits for the user to ask for an analysis'
  )

const stabilizationUris = (page: Page) =>
  page.evaluate(() => window.trimo.stabilizationStore.state.uris)

const savedStrength = (page: Page) =>
  page.evaluate(async () => {
    const present = window.trimo.editorStore.state.history.present
    const loaded = await window.trimo.loadProject(present.id).catch(() => null)
    return loaded?._tag === 'Ok'
      ? loaded.project.clips[0]?.stabilize?.strength
      : undefined
  })

flow(
  'turning stabilization off while its proxy is pending skips analysis',
  async (page) => {
    const opened = await openStabilize(page, () =>
      page.evaluate(() => window.trimo.holdProxyQueue())
    )
    await until(
      () =>
        page.evaluate(
          (id) =>
            id in window.trimo.mediaStore.state.originals &&
            !(id in window.trimo.mediaStore.state.proxies),
          opened.assetId
        ),
      Boolean,
      'the clip waits for its held proxy'
    )
    await opened.inspector.getByRole('button', { name: 'Recommended' }).click()
    await page.evaluate(() =>
      window.trimo.edit((current) => ({
        ...current,
        clips: current.clips.map((clip) => ({ ...clip, stabilize: null })),
      }))
    )
    await page.evaluate(() => window.trimo.releaseProxyQueue())
    await until(
      () =>
        page.evaluate(
          (id) => id in window.trimo.mediaStore.state.proxies,
          opened.assetId
        ),
      Boolean,
      'the held proxy finishes'
    )
    expect(await analysisTraces(page)).toEqual([])
    console.log(
      'ok: a cancelled request does not analyze after its proxy finishes'
    )
  },
  { timeoutMs: 90_000 }
)

flow(
  'stabilizing a clip analyzes its motion once, only when the user asks',
  async (page) => {
    const opened = await openStabilize(page)
    await until(
      () =>
        page.evaluate(
          (id) => id in window.trimo.mediaStore.state.proxies,
          opened.assetId
        ),
      Boolean,
      'the import finished its proxy',
      30_000
    )
    await expectNoAnalysis(page, 'importing a video starts no motion analysis')

    await opened.inspector.getByRole('button', { name: 'Recommended' }).click()
    await opened.inspector
      .getByText('Stabilized', { exact: true })
      .waitFor({ timeout: 30_000 })
    await expectProject(
      page,
      (p) => p.clips[0]?.stabilize?.strength === 0.6,
      'the clip is stabilized at Recommended'
    )
    const track = decodeMotionTrack(
      await readProxy(page, motionName(opened.assetId))
    )
    expect(track?.width).toBe(180)
    expect(track?.height).toBe(320)
    expect(track?.timesUs.length).toBeGreaterThanOrEqual(115)
    expect(track?.confidence.every((value) => value >= 0.5)).toBe(true)
    expect(track?.cut.some(Boolean)).toBe(false)
    console.log(
      'ok: the analyzer wrote a confident 180×320 track of every frame'
    )

    await opened.inspector.getByRole('button', { name: 'Most stable' }).click()
    await until(
      () => stabilizationUris(page),
      (uris) => {
        const key = stabilizationKey(opened.assetId, 1)
        return uris[key] === `proxies/${stabilizationName(key)}`
      },
      'Most stable smooths the same track'
    )
    expect(
      decodeMotionTrack(await readProxy(page, motionName(opened.assetId)))
    ).toEqual(track)
    await opened.inspector
      .getByText('Stabilized', { exact: true })
      .waitFor({ timeout: 5_000 })
  },
  { timeoutMs: 120_000 }
)

flow(
  'a stabilized clip waits for the user, and a motion track turns it ready',
  async (page) => {
    const assetId = await importClip(page)
    const key = stabilizationKey(assetId, 0.6)
    expect(stabilizationName(key)).toContain(
      `-motion${MOTION_TRACK_VERSION}.json`
    )
    await writeProxy(page, stabilizationName(key), '{broken')
    await stabilizeEveryClip(page)
    await waitsForUser(page, assetId)
    await expectNoAnalysis(page, 'nothing is analyzed until the user asks')

    await writeProxy(page, motionName(assetId), JSON.stringify(shakyTrack))
    await page.evaluate((id) => window.trimo.analyzeStabilization(id), assetId)
    await until(
      () => stabilizationUris(page),
      (uris) => uris[key] === `proxies/${stabilizationName(key)}`,
      'the stabilization file is published'
    )
    const written = JSON.parse(await readProxy(page, stabilizationName(key)))
    expect(written.version).toBe(STABILIZATION_VERSION)
    expect(written.timesUs).toEqual(shakyTrack.timesUs)
    expect(written.zoom).toBeGreaterThan(1)
    expect(MOTION_SAMPLE_INTERVAL_US).toBe(9_000)
    console.log('ok: smoothing wrote a stabilization file with a zoom')
  }
)

flow(
  'reopening a project without its caches or replacing the clip analyzes nothing',
  async (page) => {
    const assetId = await importClip(page)
    await stabilizeEveryClip(page)
    await until(
      () => savedStrength(page),
      (strength) => strength === 0.6,
      'the stabilized clip is saved'
    )
    await page.reload()
    await page.waitForFunction(() => 'trimo' in window)
    await expectProject(
      page,
      (p) => p.clips[0]?.stabilize?.strength === 0.6,
      'the project reopens with its stabilized clip'
    )
    await waitsForUser(page, assetId)
    await expectNoAnalysis(
      page,
      'reopening a project without its motion track analyzes nothing'
    )

    await page.keyboard.press('e')
    await choose(
      page,
      () =>
        page
          .getByRole('region', { name: 'Tools' })
          .getByRole('button', { name: 'Replace' })
          .click(),
      `${media}/trimo-e2e-b.mp4`
    )
    await expectProject(
      page,
      (p) => p.clips[0] !== undefined && p.clips[0].assetId !== assetId,
      'the clip plays the replacement'
    )
    expect((await project(page)).clips[0]?.stabilize ?? null).toBeNull()
    await expectNoAnalysis(page, 'replacing the media analyzes nothing')
  },
  { timeoutMs: 90_000 }
)

await gpuFlow(
  'the preview and the export show the stabilized picture',
  async (page) => {
    await page.addInitScript(() =>
      Reflect.deleteProperty(window, 'showSaveFilePicker')
    )
    const opened = await openStabilize(page)
    await writeProxy(
      page,
      motionName(opened.assetId),
      JSON.stringify(shakyTrack)
    )
    await movePlayhead(page, 2_000_000)
    const preview = page
      .getByRole('region', { name: 'Preview' })
      .locator('canvas')
      .first()
    const shot = () => preview.screenshot()
    const settled: { shot: Buffer } = { shot: Buffer.alloc(0) }
    await until(
      async () => {
        const next = await shot()
        const same = next.equals(settled.shot)
        settled.shot = next
        return same
      },
      (same) => same,
      'the preview settles'
    )
    const before = settled.shot
    await Bun.write(`${root}/e2e/results/stabilize-preview-off.png`, before)

    await opened.inspector.getByRole('button', { name: 'Recommended' }).click()
    await opened.inspector
      .getByText('Stabilized', { exact: true })
      .waitFor({ timeout: 30_000 })
    await until(shot, (after) => !after.equals(before), 'the preview zooms in')
    await Bun.write(
      `${root}/e2e/results/stabilize-preview-on.png`,
      await shot()
    )
    await page.screenshot({ path: `${root}/e2e/results/stabilize-editor.png` })

    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Export', exact: true })
      .click()
    const status = page.getByRole('region', { name: 'Export', exact: true })
    await status.locator('progress[value="100"]').waitFor({ timeout: 60_000 })
    const download = page.waitForEvent('download')
    await status.getByRole('button', { name: 'Download', exact: true }).click()
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(Bun.file(await (await download).path())),
    })
    expect((await input.getPrimaryVideoTrack())?.codec).toBe('avc')
    expect(Math.abs((await input.computeDuration()) - 4)).toBeLessThan(0.1)
    input.dispose()
    console.log('ok: exported the stabilized clip')
  },
  { timeoutMs: 120_000 }
)
