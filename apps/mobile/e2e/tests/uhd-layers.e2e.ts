import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { type Device, test } from '@e2e-dev/mobile'
import {
  addOverlay,
  type Asset,
  createProject,
  insertClips,
  toProjectArchive,
} from '@trimo/core'
import { expect, type Screen } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { freshApp, tapOnceSettled } from './support/app.ts'
import { writeArchive } from './support/fixture.ts'
import { centerBrightness, pixelDifference } from './support/pixels.ts'
import {
  openArchiveBeforeOptimization,
  openProjectArchive,
} from './support/project.ts'
import { dragScript, scrubBy, timelinePoint } from './support/timeline.ts'

const longClip = process.env.TRIMO_UHD_LONG_CLIP
const clip = longClip || process.env.TRIMO_UHD_CLIP

if (clip) {
  const open =
    process.env.TRIMO_WAIT_FOR_PROXIES === '1'
      ? openProjectArchive
      : openArchiveBeforeOptimization
  const scenario = longClip
    ? process.env.TRIMO_UHD_BURST === '1'
      ? { name: 'rapid seeks', run: checkBurst, counts: [3] }
      : { name: 'forward seeks', run: checkForward, counts: [3] }
    : process.env.TRIMO_UHD_RETURN === '1'
      ? { name: 'return', run: checkReturn, counts: [1, 2, 3] }
      : { name: 'playback and seek', run: checkRelease, counts: [1, 2, 3] }
  for (const count of scenario.counts) {
    test(`UHD ${scenario.name} with ${count} sources`, async ({
      app,
      device,
      screen,
    }) => {
      await freshApp({ app, device, screen })
      const name = `trimo-e2e-uhd-${count}.trimo`
      const local = resolve(tmpdir(), name)
      await writeArchive(local, archive(clip, count))
      await open(device, screen, local, name)
      expect(await screen.getByRole('button', 'Skip').isVisible()).toBe(false)
      await scenario.run(screen, device)
      const pid = adb(device, 'shell', 'pidof', PACKAGE).trim()
      await tapOnceSettled(screen.getByRole('button', 'Close'))
      await expect(screen.getByTestId('home-hero')).toBeVisible()
      const errors = adb(
        device,
        'logcat',
        '-d',
        `--pid=${pid}`,
        '-s',
        'TrimoPreviewView:E',
        'CompPlayerInternal:E'
      )
      expect(errors).not.toContain('Playback error')
      expect(errors).not.toContain('error while releasing the player')
    })
  }
}

async function checkBurst(screen: Screen, device: Device) {
  const preview = screen.getByTestId('preview')
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue('00:00 / 03:00')
  await expect
    .poll(async () => centerBrightness(await preview.screenshot('initial')))
    .toBeGreaterThan(12)
  const from = await timelinePoint(screen, device, 1.15, 4)
  const to = await timelinePoint(screen, device, -1.15, 4)
  const first = await preview.screenshot('zero')
  const opening = process.env.TRIMO_UHD_OPENING
  if (opening === 'play' || opening === 'fine') {
    if (opening === 'fine') {
      const near = await timelinePoint(screen, device, 0.35, 4)
      adb(device, 'shell', dragScript(from, near, 0.04, 2) + ' && sleep 0.7')
      const capture = await preview.screenshot('fine')
      expect(pixelDifference(first, capture)).toBeGreaterThan(0.02)
      const reference = process.env.TRIMO_UHD_REFERENCE
      if (reference) {
        expect(
          pixelDifference(resolve(reference, 'fine.png'), capture)
        ).toBeLessThan(0.02)
      }
    }
    await screen.getByRole('button', 'Play').tap({ timeout: 15_000 })
    await expect(timecode).toHaveValue(/^00:0[3-9] \/ 03:00$/, {
      timeout: 15_000,
    })
    await screen.getByRole('button', 'Pause').tap({ timeout: 15_000 })
    expect(
      pixelDifference(first, await preview.screenshot('playing'))
    ).toBeGreaterThan(0.02)
    return
  }
  if (process.env.TRIMO_UHD_PREDICT === '1') {
    const jump = dragScript(from, to, 0.04, 2)
    const back = dragScript(to, from, 0.04, 2)
    const fine = dragScript(
      from,
      await timelinePoint(screen, device, 0.35, 4),
      0.04,
      2
    )
    const groups = [
      [jump, jump, jump],
      [fine],
      [jump, jump, jump, back],
      [jump, jump, jump],
    ]
    const reference = process.env.TRIMO_UHD_REFERENCE
    let previous = first
    for (const [index, steps] of groups.entries()) {
      adb(device, 'shell', steps.join(' && sleep 0.25 && ') + ' && sleep 0.7')
      await expect(timecode).toHaveValue(`00:0${[3, 3, 6, 9][index]} / 03:00`)
      const capture = await preview.screenshot(`stop-${index}`)
      expect(pixelDifference(previous, capture)).toBeGreaterThan(0.02)
      if (reference) {
        expect(
          pixelDifference(resolve(reference, `stop-${index}.png`), capture)
        ).toBeLessThan(0.02)
      }
      previous = capture
    }
    await screen.getByRole('button', 'Play').tap({ timeout: 15_000 })
    await expect(timecode).toHaveValue(/^00:(1[2-9]|2\d) /, { timeout: 15_000 })
    return
  }
  const gestures = Array.from({ length: 30 }, (_, index) =>
    dragScript(from, to, (index % 6) / 100, 2)
  )
  adb(device, 'shell', gestures.join(' && sleep 0.25 && '))
  await expect(timecode).toHaveValue(/^00:3[45] \/ 03:00$/)
  const final = await preview.screenshot('final')
  expect(pixelDifference(first, final)).toBeGreaterThan(0.035)
  const reference = process.env.TRIMO_UHD_REFERENCE
  if (reference) {
    expect(
      pixelDifference(resolve(reference, 'final.png'), final)
    ).toBeLessThan(0.02)
  }
  await screen.getByRole('button', 'Play').tap({ timeout: 15_000 })
  await expect(timecode).toHaveValue(/^00:(3[7-9]|[45]\d) /, {
    timeout: 15_000,
  })
}

async function checkForward(screen: Screen, device: Device) {
  const preview = screen.getByTestId('preview')
  await expect
    .poll(async () => centerBrightness(await preview.screenshot('initial')))
    .toBeGreaterThan(12)
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:00 \/ 03:00$/)
  const captures: string[] = []
  let previous = await preview.screenshot('zero')
  for (const index of [1, 2, 3, 4, 5]) {
    await scrubBy(screen, device, 1.3, 0.05)
    let next = previous
    await expect
      .poll(async () => {
        next = await preview.screenshot(`step-${index}`)
        return pixelDifference(previous, next)
      })
      .toBeGreaterThan(0.035)
    captures.push(next)
    previous = next
  }
  await tapOnceSettled(screen.getByRole('button', 'Play'))
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:0[8-9] /, {
    timeout: 15000,
  })
  const reference = process.env.TRIMO_UHD_REFERENCE
  if (reference) {
    captures.forEach((capture, index) => {
      const wanted = resolve(reference, `step-${index + 1}.png`)
      expect(pixelDifference(wanted, capture)).toBeLessThan(0.02)
    })
  }
}

async function checkReturn(screen: Screen, device: Device) {
  const preview = screen.getByTestId('preview')
  const timecode = screen.getByTestId('timecode')
  const sample = async (name: string) => preview.screenshot(name)
  await scrubBy(screen, device, 1.5, 0.05)
  const originalTime = await timecode.inputValue()
  await expect
    .poll(async () => centerBrightness(await sample('visible')))
    .toBeGreaterThan(10)
  const first = await sample('first')
  await scrubBy(screen, device, 2.5, 0.05)
  const movedTime = await timecode.inputValue()
  let forward = first
  await expect
    .poll(async () => {
      forward = await sample('ahead')
      return pixelDifference(first, forward)
    })
    .toBeGreaterThan(0.035)
  await scrubBy(screen, device, -2.5, 0.05)
  await expect(timecode).toHaveValue(originalTime)
  await expect
    .poll(async () => pixelDifference(first, await sample('return')))
    .toBeLessThan(0.02)
  await scrubBy(screen, device, 2.5, 0.05)
  await expect(timecode).toHaveValue(movedTime)
  await expect
    .poll(async () => pixelDifference(forward, await sample('again')))
    .toBeLessThan(0.02)
  await tapOnceSettled(screen.getByRole('button', 'Play'))
  await expect(timecode).toHaveValue(/^00:0[6-9] /, { timeout: 15_000 })
}

async function checkRelease(screen: Screen, device: Device) {
  await tapOnceSettled(screen.getByRole('button', 'Play'))
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:0[1-9] \/ 00:12$/,
    { timeout: 15000 }
  )
  await screen.getByRole('button', 'Pause').tap()
  const preview = screen.getByTestId('preview')
  const first = await preview.screenshot('start')
  expect(centerBrightness(first)).toBeGreaterThan(12)
  await scrubBy(screen, device, 1.4, 0.05)
  await expect
    .poll(async () => pixelDifference(first, await preview.screenshot('seek')))
    .toBeGreaterThan(0.02)
}

const archive = (uri: string, count: number) => {
  const asset: Asset = {
    id: 'source',
    uri,
    kind: 'video',
    width: 3840,
    height: 2160,
    durationUs: longClip ? 180_000_000 : 12_000_000,
  }
  const main = insertClips(
    createProject({ id: 'uhd', name: 'UHD layers', now: 0 }),
    [{ clipId: 'main', asset }],
    0
  )
  const project = Array.from(
    { length: count - 1 },
    (_, i) => `layer-${i}`
  ).reduce((current, id) => addOverlay(current, { ...asset, id }, id, 0), main)
  const files = toProjectArchive(
    {
      ...project,
      overlays: project.overlays.map((layer, i) => ({
        ...layer,
        transform: { ...layer.transform, scale: 0.4, x: 0.25 + 0.5 * i },
      })),
    },
    { appVersion: 'e2e', now: 0 }
  )
  const blob = new Blob([readFileSync(uri)])
  return [
    { path: 'manifest.json', blob: new Blob([files.manifest]) },
    { path: 'project.json', blob: new Blob([files.project]) },
    ...files.media.map((file) => ({ path: file.path, blob })),
  ]
}
