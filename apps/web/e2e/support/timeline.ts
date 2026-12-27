import type { Page } from 'playwright'
import { until } from './app'

export const settledView = async (page: Page) => {
  const read = () => page.evaluate(() => window.trimo.initialView())
  await until(read, Boolean, 'the timeline reports its view')
  let previous = await read()
  for (;;) {
    await Bun.sleep(400)
    const current = await read()
    if (JSON.stringify(current) === JSON.stringify(previous)) return current!
    previous = current
  }
}

export const xOf = async (page: Page, timeUs: number) => {
  const view = await settledView(page)
  return ((timeUs - view.startUs) * view.pxPerSecond) / 1_000_000
}
