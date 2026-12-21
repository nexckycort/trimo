import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://trimo.evuo.cc',
  integrations: [
    sitemap({ filter: (page) => !page.includes('/social-preview/') }),
  ],
  build: { inlineStylesheets: 'always' },
})
