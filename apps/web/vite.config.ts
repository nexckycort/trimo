import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import icons from 'unplugin-icons/vite'
import { defaultClientConditions, defineConfig } from 'vite'
import packageJson from './package.json' with { type: 'json' }

const crossOriginIsolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    icons({ compiler: 'jsx', jsx: 'react' }),
    {
      name: 'pages-asset-headers',
      apply: 'build',
      writeBundle(options, bundle) {
        if (!options.dir) return
        const headers = join(options.dir, '_headers')
        const existing = readFileSync(headers, 'utf8').match(/^\S/gm) ?? []
        const rules = Object.keys(bundle)
          .filter((file) =>
            /^assets\/[\w.-]+-[\w-]{8}\.(js|css|wasm)$/.test(file)
          )
          .sort()
          .slice(0, Math.max(0, 100 - existing.length))
          .map(
            (file) =>
              `\n/${file}\n  Cache-Control: public, max-age=31536000, immutable\n`
          )
        appendFileSync(headers, rules.join(''))
      },
    },
  ],
  define: {
    'import.meta.env.VITE_TRIMO_VERSION': JSON.stringify(packageJson.version),
    'import.meta.env.VITE_TRIMO_COMMIT': JSON.stringify(
      (process.env.GITHUB_SHA ?? '').slice(0, 7)
    ),
  },
  resolve: {
    tsconfigPaths: true,
    conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions],
    dedupe: ['mediabunny'],
  },
  build: {
    rolldownOptions: {
      input: {
        editor: fileURLToPath(new URL('./index.html', import.meta.url)),
        render: fileURLToPath(new URL('./render.html', import.meta.url)),
      },
    },
  },
  server: { headers: crossOriginIsolation },
  preview: { headers: crossOriginIsolation },
})
