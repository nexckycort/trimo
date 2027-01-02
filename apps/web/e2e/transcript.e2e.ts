import { expect } from 'bun:test'
import { isCaption, projectDurationUs, speechFileName } from '@trimo/core'
import { en } from '@trimo/i18n/web'
import type { Page } from 'playwright'
import {
  openEditorWith,
  choose,
  expectProject,
  flow,
  history,
  movePlayhead,
  project,
  savedProject,
  savedSession,
  toolsHome,
  until,
} from './support/app'
import { clicksWav } from './support/clicks-wav'

const labels = en.transcript

const countSpeechRuns = async (page: Page) => {
  const runs = { count: 0 }
  await page.exposeFunction('speechRun', () => {
    runs.count++
  })
  await page.addInitScript(() => {
    new BroadcastChannel('speech').addEventListener('message', () =>
      Reflect.get(window, 'speechRun')()
    )
  })
  return runs
}

const makeCaptions = async (page: Page, words: string) => {
  await page.evaluate(() => {
    window.trimo.select(null)
    window.trimo.edit((current) => ({
      ...current,
      texts: current.texts.filter((text) => text.group !== 'captions'),
    }))
  })
  await toolsHome(page)
  await page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Text', exact: true })
    .click()
  await page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Captions' })
    .click()
  await page.getByRole('combobox', { name: 'Language' }).selectOption('auto')
  await page
    .getByRole('button', { name: en.captions.generate, exact: true })
    .click()
  await expectProject(
    page,
    (p) =>
      p.texts
        .filter(isCaption)
        .map((text) => text.text)
        .join(' ') === words,
    `captions say "${words}"`
  )
}

const openSpeech = async (page: Page) => {
  await page.route(/\/assets\/whisper\.worker-[\w-]+\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: { 'Cross-Origin-Embedder-Policy': 'require-corp' },
      body: `
        self.onmessage = ({ data }) => {
          if (data.type === "check") postMessage({ type: "checked", cached: true })
          if (data.type === "transcribe") {
            new BroadcastChannel("speech").postMessage("heard")
            const words = [
              { text: "Hi", startUs: 200000, endUs: 480000 },
              { text: "so", startUs: 500000, endUs: 500000 },
              { text: "um", startUs: 550000, endUs: 850000 },
              { text: "there", startUs: 1700000, endUs: 2300000 },
              { text: "uh", startUs: 3000000, endUs: 3400000 },
              { text: "friend", startUs: 4000000, endUs: 4800000 }
            ]
            postMessage({
              type: "transcribed",
              segments: [{ text: "Hi so um there uh friend", startUs: 200000, endUs: 4800000, words }]
            })
          }
        }
      `,
    })
  )
  await openEditorWith(
    page,
    import.meta.dir + '/fixtures/transcript-video.webm'
  )
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'speech is on the timeline'
  )
}

const transcribe = async (page: Page) => {
  await toolsHome(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).click()
  await tools.getByRole('button', { name: 'Transcript', exact: true }).click()
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await inspector
    .getByRole('combobox', { name: 'Language' })
    .selectOption('auto')
  await inspector.getByRole('button', { name: 'Transcribe clip' }).click()
  return inspector
}

flow(
  'transcript suggestions cut the media only after review and undo together',
  async (page) => {
    await openSpeech(page)
    const inspector = await transcribe(page)
    await inspector
      .getByRole('button', { name: 'Select filler suggestions (2)' })
      .click()
    const review = inspector.getByRole('button', { name: 'Review cut' })
    await review.click()
    const dialog = page.getByRole('alertdialog', {
      name: 'Cut these words from your video?',
    })
    const before = await project(page)
    const snapshot = await history(page)
    expect(before.clips.length).toBe(1)
    expect(await dialog.innerText()).toContain('0.70 s')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    expect((await history(page)).steps).toBe(snapshot.steps)
    await review.click()
    await dialog
      .getByRole('button', { name: 'Cut selected audio and video' })
      .click()
    await expectProject(
      page,
      (p) =>
        p.clips.length === 3 &&
        projectDurationUs(p) === projectDurationUs(before) - 700_000,
      'the words are removed in one magnetic cut'
    )
    expect((await history(page)).steps).toBe(snapshot.steps + 1)
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) =>
        p.clips.length === 1 &&
        projectDurationUs(p) === projectDurationUs(before),
      'undo restores the original clip'
    )
  }
)

flow(
  'transcript protects an untimed word between selected neighbours',
  async (page) => {
    await openSpeech(page)
    const inspector = await transcribe(page)
    const untimed = inspector.getByRole('button', { name: 'so, 0.50 s' })
    expect(await untimed.isDisabled()).toBe(true)
    expect(await untimed.getAttribute('title')).toBe(labels.untimed)
    await inspector.getByRole('button', { name: 'Hi, 0.20 s' }).click()
    await inspector
      .getByRole('button', { name: 'um, 0.55 s' })
      .click({ modifiers: ['Shift'] })
    expect(await untimed.getAttribute('aria-pressed')).toBe('false')
    await inspector.getByText(labels.tiny).waitFor()
    expect(
      await inspector.getByRole('button', { name: labels.review }).isDisabled()
    ).toBe(true)
    expect((await project(page)).clips).toHaveLength(1)
  }
)

flow(
  'transcript shortens a spanning caption and blocks audio starting inside a cut',
  async (page) => {
    await openSpeech(page)
    await page.evaluate(() => window.trimo.select(null))
    await toolsHome(page)
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Captions' }).click()
    await choose(
      page,
      () => page.getByRole('button', { name: 'Import .srt or .vtt' }).click(),
      {
        name: 'speech.srt',
        mimeType: 'application/x-subrip',
        buffer: Buffer.from(
          '1\n00:00:00,200 --> 00:00:02,300\nHi so um there\n'
        ),
      }
    )
    await expectProject(
      page,
      (p) => p.texts[0]?.endUs === 2_300_000,
      'caption spans the filler'
    )
    const inspector = await transcribe(page)
    const filler = inspector.getByRole('button', { name: 'um, 0.55 s' })
    await filler.click()
    const review = inspector.getByRole('button', { name: labels.review })
    await review.click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: labels.remove })
      .click()
    await expectProject(
      page,
      (p) =>
        p.clips.length === 2 &&
        p.texts[0]?.text === 'Hi so um there' &&
        p.texts[0].endUs === 2_000_000,
      'the caption remains and shortens by the cut duration'
    )
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.clips.length === 1,
      'undo restores the filler'
    )
    await page.evaluate(() => window.trimo.select(null))
    await toolsHome(page)
    await movePlayhead(page, 650_000)
    await tools.getByRole('button', { name: 'Audio' }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Music' }).click(),
      {
        name: 'clicks.wav',
        mimeType: 'audio/wav',
        buffer: clicksWav(1, 0.5),
      }
    )
    await expectProject(
      page,
      (p) => p.audioClips[0]?.startUs === 650_000,
      'audio starts during the filler'
    )
    await transcribe(page)
    await filler.click()
    await inspector.getByText(labels.layers).waitFor()
    expect(await review.isDisabled()).toBe(true)
  }
)

flow(
  'captions reuse the words already recognized until the user asks again',
  async (page) => {
    const runs = await countSpeechRuns(page)
    await openSpeech(page)
    const inspector = await transcribe(page)
    await inspector
      .getByRole('button', { name: 'Select filler suggestions (2)' })
      .waitFor()
    await makeCaptions(page, 'Hi so um there uh friend')
    expect(runs.count).toBe(1)

    await transcribe(page)
    await inspector
      .getByRole('button', { name: 'Select filler suggestions (2)' })
      .click()
    await inspector.getByRole('button', { name: labels.review }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: labels.remove })
      .click()
    await expectProject(page, (p) => p.clips.length === 3, 'the words are cut')
    await makeCaptions(page, 'Hi so there friend')
    expect(runs.count).toBe(1)

    const saved = await until(
      () => savedProject(page),
      (p) => p?.clips.length === 3,
      'the cut project is saved'
    )
    await until(
      () => savedSession(page),
      (session) => session?.menu === 'menu:text',
      'the open menu is saved'
    )
    await page.reload()
    await page
      .getByRole('region', { name: 'Tools' })
      .getByRole('button', { name: 'Back', exact: true })
      .waitFor()
    await makeCaptions(page, 'Hi so there friend')
    expect(runs.count).toBe(1)

    await page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory()
      const file = await (
        await root.getDirectoryHandle('proxies')
      ).getFileHandle(name)
      const writable = await file.createWritable({ keepExistingData: true })
      await writable.truncate(40)
      await writable.close()
    }, speechFileName(saved!.clips[0]!.assetId))
    await page.evaluate(() =>
      window.trimo.edit((current) => ({
        ...current,
        clips: [{ ...current.clips[0]!, inUs: 0, outUs: 5_000_000 }],
      }))
    )
    await makeCaptions(page, 'Hi so um there uh friend')
    expect(runs.count).toBe(2)

    await transcribe(page)
    await inspector.getByRole('button', { name: labels.again }).click()
    await until(
      async () => runs.count,
      (count) => count === 3,
      'asking again recognizes the clip again'
    )
  }
)

flow('captions cover a sped-up clip next to a normal one', async (page) => {
  await openSpeech(page)
  const inspector = await transcribe(page)
  await inspector
    .getByRole('button', { name: 'Select filler suggestions (2)' })
    .waitFor()
  await page.evaluate(() =>
    window.trimo.edit((current) => {
      const clip = current.clips[0]!
      return {
        ...current,
        clips: [
          { ...clip, outUs: 1_500_000 },
          {
            ...clip,
            id: 'fast',
            inUs: 1_600_000,
            outUs: 5_000_000,
            speed: 2,
          },
        ],
      }
    })
  )
  await makeCaptions(page, 'Hi so um there uh friend')
  const last = (await project(page)).texts.findLast(isCaption)!
  expect(last.startUs + (last.wordStartsUs?.at(-1) ?? 0)).toBe(2_700_000)
})
