import { expect } from 'bun:test'
import { en } from '@trimo/i18n/web'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  media,
  openEditor,
  project,
  toolsHome,
  until,
} from './support/app'
import {
  downloadsOf,
  startExport,
  toneLevelDb,
  withoutPickers,
} from './support/export'

const RATE = 48_000
const copy = en.audio

const wav = (seconds: number, sample: (second: number) => number) => {
  const frames = RATE * seconds
  const bytes = new DataView(new ArrayBuffer(44 + frames * 2))
  const text = (offset: number, value: string) =>
    new TextEncoder()
      .encode(value)
      .forEach((byte, index) => bytes.setUint8(offset + index, byte))
  text(0, 'RIFF')
  bytes.setUint32(4, 36 + frames * 2, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, RATE, true)
  bytes.setUint32(28, RATE * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, frames * 2, true)
  Array.from({ length: frames }, (_, frame) =>
    bytes.setInt16(
      44 + frame * 2,
      Math.round(sample(frame / RATE) * 32_767),
      true
    )
  )
  return Buffer.from(bytes.buffer)
}

const steadyMusic = wav(7, (t) => 0.3 * Math.sin(2 * Math.PI * 220 * t))

const spokenBursts = wav(7, (t) =>
  (t >= 1 && t < 2) || (t >= 4 && t < 5)
    ? 0.2 * Math.sin(2 * Math.PI * 900 * t)
    : 0
)

const addMusic = async (page: Page, name: string, buffer: Buffer) => {
  const tools = page.getByRole('region', { name: 'Tools' })
  const before = (await project(page)).audioClips.length
  await page.evaluate(() => window.trimo.select(null))
  await toolsHome(page)
  await tools.getByRole('button', { name: 'Audio' }).click()
  await choose(
    page,
    () => tools.getByRole('button', { name: 'Music' }).click(),
    {
      name,
      mimeType: 'audio/wav',
      buffer,
    }
  )
  await expectProject(
    page,
    (current) => current.audioClips.length === before + 1,
    `${name} is on the timeline`
  )
  return (await project(page)).audioClips.at(-1)?.id ?? ''
}

const select = (page: Page, id: string) =>
  page.evaluate((clipId) => {
    window.trimo.select({ scope: 'audio', id: clipId })
  }, id)

const openCleanup = async (page: Page) => {
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: copy.cleanup, exact: true }).click()
  return page.getByRole('complementary', { name: 'Inspector' })
}

flow(
  'the clean up panel sets enhance voice, noise reduction and ducking',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const music = await addMusic(page, 'music.wav', steadyMusic)
    await select(page, music)
    const inspector = await openCleanup(page)

    await inspector.getByRole('switch', { name: copy.enhanceVoice }).click()
    await expectProject(
      page,
      (current) => current.audioClips[0]?.enhanceVoice === true,
      'Enhance voice turns on'
    )
    await inspector
      .getByRole('slider', { name: copy.noiseReduction })
      .press('End')
    await expectProject(
      page,
      (current) => current.audioClips[0]?.noiseReduction === 1,
      'Noise reduction reaches its maximum'
    )
    await inspector.getByRole('switch', { name: copy.duck }).click()
    await expectProject(
      page,
      (current) => current.audioClips[0]?.duck?.amountDb === 12,
      'Lowering under voices starts from the defaults'
    )
    await inspector.getByRole('slider', { name: copy.duckAmount }).press('End')
    await expectProject(
      page,
      (current) => current.audioClips[0]?.duck?.amountDb === 30,
      'The amount follows its slider'
    )
    await expectProject(
      page,
      (current) =>
        Object.values(current.voiceActivity ?? {}).some(
          (activity) => activity.ranges.length > 0
        ),
      'the voice of the video is measured once and stored',
      30_000
    )
    const notice = inspector.locator('p[role="status"]')
    await until(
      () => notice.innerText(),
      (text) => text === '',
      'nothing is left to say once the voices are known'
    )

    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (current) => current.audioClips[0]?.duck?.amountDb === 12,
      'Undo steps back over the amount'
    )
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (current) =>
        current.audioClips[0]?.duck === undefined &&
        Object.keys(current.voiceActivity ?? {}).length > 0,
      'Undo turns ducking off and keeps the measured voices'
    )
  }
)

await gpuFlow(
  'ducking lowers the music under a voice in the exported audio',
  async (page) => {
    await withoutPickers(page)
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Audio' }).click()
    await tools.getByRole('button', { name: en.audio.clipVolume }).click()
    await page
      .getByRole('complementary', { name: 'Inspector' })
      .getByRole('button', { name: en.audio.muteMainTrack })
      .click()
    await expectProject(
      page,
      (current) => current.mainTrackMuted === true,
      'the video sound is muted so only the voice clip speaks'
    )
    const music = await addMusic(page, 'music.wav', steadyMusic)
    const voice = await addMusic(page, 'voice.wav', spokenBursts)
    await select(page, voice)
    const inspector = await openCleanup(page)
    await inspector.getByRole('switch', { name: copy.isVoice }).click()
    await select(page, music)
    await inspector.getByRole('switch', { name: copy.duck }).click()
    await expectProject(
      page,
      (current) =>
        (current.voiceActivity?.[
          current.audioClips.find((clip) => clip.id === voice)?.assetId ?? ''
        ]?.ranges.length ?? 0) === 2,
      'both bursts of the voice are found',
      30_000
    )

    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog
      .getByRole('combobox', { name: /^Format/ })
      .selectOption({ label: en.webExport.formats.audio })
    await dialog
      .getByRole('combobox', { name: 'Audio format' })
      .selectOption({ label: en.webExport.audioContainers.wav })
    await startExport(dialog)
    const [file] = await downloadsOf(page, 1)
    const level = (from: number, to: number) =>
      toneLevelDb(file?.path ?? '', 220, from, to)
    const clear = await level(0.1, 0.6)
    const open = [clear, await level(2.7, 3.7), await level(5.7, 6.9)]
    const ducked = [await level(1.2, 1.9), await level(4.2, 4.9)]
    open.forEach((value) => expect(Math.abs(value - clear)).toBeLessThan(0.5))
    ducked.forEach((value) => {
      expect(value - clear).toBeGreaterThan(-13.5)
      expect(value - clear).toBeLessThan(-10.5)
    })
    console.log(
      `ok: music ${clear.toFixed(1)} dB in the clear, ${ducked.map((value) => value.toFixed(1)).join(' / ')} dB under the voice`
    )
  },
  { timeoutMs: 150_000 }
)
