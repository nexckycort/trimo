import { defineConfig } from 'vite'

export default defineConfig({
  root: import.meta.dirname,
  worker: { format: 'es' },
  publicDir: '../../../scripts/bench/fixtures/project',
  server: {
    host: '127.0.0.1',
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
})
