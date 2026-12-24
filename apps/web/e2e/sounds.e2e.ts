import type { Page } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditor,
  until,
} from './support/app'

const saved = (page: Page) =>
  until(
    () =>
      page.evaluate(async () => {
        const id = window.trimo.editorStore.state.history.present.id
        const found = await window.trimo.loadProject(id)
        return found._tag === 'Ok' ? found.project.audioClips : []
      }),
    (clips) => clips.length === 2 && clips[1]!.fadeInUs > 0,
    'the sounds are saved'
  )

flow('sound effects are searched, added and edited', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  await tools.getByRole('button', { name: 'Audio', exact: true }).click()
  await tools.getByRole('button', { name: 'Sound effects' }).click()

  await inspector
    .getByRole('searchbox', { name: 'Search sounds' })
    .fill('digital')
  await inspector
    .getByRole('button', { name: 'Add Digital click to favorites' })
    .click()
  await inspector.getByRole('searchbox', { name: 'Search sounds' }).fill('')
  await inspector.getByRole('radio', { name: 'Favorites' }).click()
  await inspector.getByRole('button', { name: 'Play Digital click' }).click()
  await movePlayhead(page, 1_000_000)
  await inspector
    .getByRole('button', { name: 'Add Digital click at the playhead' })
    .click()
  await page.getByText('Digital click added').waitFor()
  await expectProject(
    page,
    (p) =>
      p.audioClips[0]?.startUs === 1_000_000 &&
      p.assets['sound-click-digital']?.durationUs === 250_000,
    'the effect is added at the playhead'
  )

  await page.evaluate(() => {
    const clip = window.trimo.editorStore.state.history.present.audioClips[0]!
    window.trimo.select({ scope: 'audio', id: clip.id })
  })
  await tools.getByRole('button', { name: 'Duplicate', exact: true }).click()
  await expectProject(
    page,
    (p) => p.audioClips[1]?.startUs === 1_250_000,
    'the copy follows the effect'
  )
  await tools.getByRole('button', { name: 'Volume', exact: true }).click()
  await inspector.getByRole('button', { name: 'Mute' }).click()
  await expectProject(page, (p) => p.audioClips[1]?.volume === 0, 'muted')
  await tools.getByRole('button', { name: 'Fade', exact: true }).click()
  await inspector.getByRole('slider', { name: 'Fade in' }).press('End')
  await expectProject(
    page,
    (p) => p.audioClips[1]?.fadeInUs === 250_000,
    'a fade as long as the effect'
  )

  await saved(page)
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  await expectProject(
    page,
    (p) => p.audioClips.length === 2 && p.audioClips[1]?.volume === 0,
    'the effects survive a reload'
  )
})
