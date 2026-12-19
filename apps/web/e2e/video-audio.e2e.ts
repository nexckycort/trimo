import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
} from './support/app'

const VIDEO_US = 4_000_000

const openAudioMenu = async (page: Page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit' }).waitFor()
  await tools.getByRole('button', { name: 'Audio' }).click()
  return tools
}

flow('the sound of another video lands on the audio track', async (page) => {
  const tools = await openAudioMenu(page)
  await choose(
    page,
    () => tools.getByRole('button', { name: 'From video' }).click(),
    `${media}/trimo-e2e-b.mp4`
  )
  await expectProject(
    page,
    (p) => {
      const sound = p.audioClips.at(0)
      return (
        p.clips.length === 1 &&
        p.overlays.length === 0 &&
        p.audioClips.length === 1 &&
        sound?.startUs === 0 &&
        sound.outUs - sound.inUs === VIDEO_US &&
        p.assets[sound.assetId]?.kind === 'video' &&
        sound.assetId !== p.clips.at(0)?.assetId
      )
    },
    'From video adds only an audio clip of the picked video'
  )
  await tools.getByRole('button', { name: 'Split' }).waitFor()
  console.log('ok: the new audio clip is selected')
  await page.getByRole('button', { name: 'Add all' }).waitFor({
    state: 'detached',
  })
  console.log('ok: the video does not show up in the media bin')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.audioClips.length === 0 && p.clips.length === 1,
    'Undo removes the sound'
  )
})

flow('a video without sound adds nothing', async (page) => {
  const tools = await openAudioMenu(page)
  await choose(
    page,
    () => tools.getByRole('button', { name: 'From video' }).click(),
    `${import.meta.dirname}/fixtures/silent-video.mp4`
  )
  await page.getByText('This video has no sound.').waitFor()
  await expectProject(
    page,
    (p) => p.audioClips.length === 0 && Object.keys(p.assets).length === 1,
    'the silent video is not added'
  )
})
