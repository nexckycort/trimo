import { choose, flow, media, openEditor } from './support/app'

flow(
  'the preview says when imported media is being optimized',
  async (page) => {
    await openEditor(page)
    await page.evaluate(() => window.trimo.holdProxyQueue())
    await choose(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const notice = page.getByRole('progressbar', { name: 'Optimizing media…' })
    await notice.waitFor()
    await page.getByRole('button', { name: 'Add all' }).click()
    await notice.waitFor()

    await page.evaluate(() => window.trimo.releaseProxyQueue())
    await notice.waitFor({ state: 'detached' })
  }
)
