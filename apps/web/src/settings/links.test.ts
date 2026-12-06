import { describe, expect, test } from 'bun:test'
// oxlint-disable-next-line eslint/no-restricted-imports -- the landing site is not a workspace package; this test keeps both sites' links equal
import {
  CONTACT_EMAIL,
  GITHUB_URL,
  LICENSE_URL,
} from '../../../landing/src/site'

const landing = `${import.meta.dir}/../../../landing`

describe('about links', () => {
  test('match the landing page', async () => {
    const links = await import('./links')
    expect(links.CONTACT_EMAIL).toBe(CONTACT_EMAIL)
    expect(links.GITHUB_URL).toBe(GITHUB_URL)
    expect(links.LICENSE_URL).toBe(LICENSE_URL)
    expect(await Bun.file(`${landing}/astro.config.mjs`).text()).toContain(
      `site: '${links.WEBSITE_URL}'`
    )
    const privacyPage = new URL(links.PRIVACY_URL).pathname.slice(0, -1)
    expect(
      await Bun.file(`${landing}/src/pages${privacyPage}.astro`).exists()
    ).toBe(true)
  })
})
