import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://trimo.evuo.cc',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'always' },
})
