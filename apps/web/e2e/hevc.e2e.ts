import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  until,
} from './support/app'

flow('an HEVC file decodes through the wasm fallback', async (page) => {
  await openEditor(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-hevc.mov`
  )
  await expectProject(
    page,
    (p) => Object.keys(p.assets).length === 1,
    'the HEVC file imports'
  )
  await page.getByTestId('bin-item').first().waitFor()
  await until(
    () =>
      page.evaluate(
        () => Object.keys(window.trimo.mediaStore.state.proxies).length
      ),
    (count) => count === 1,
    'the proxy decodes every HEVC frame through the wasm decoder'
  )
  await page.getByRole('button', { name: 'Add all' }).click()
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'the clip joins the timeline'
  )

  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-hevc.mov`
  )
  await expectProject(
    page,
    (p) => p.clips.length === 2,
    'a second import works'
  )
})
