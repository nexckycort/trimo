import { rm } from 'node:fs/promises'
import { results, root, webDist } from './paths'

await rm(results, { recursive: true, force: true })
await Bun.$`bun run build --outDir ${webDist} --emptyOutDir --logLevel warn`
  .cwd(root)
  .env({ ...process.env, VITE_E2E: 'true' })
