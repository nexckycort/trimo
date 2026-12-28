import { rm } from 'node:fs/promises'
import { results, root, webDist } from './paths'

const stamp = `${root}/node_modules/.trimo-e2e/key`

const buildWeb = async () => {
  const key = await buildKey()
  if (await isBuilt(key)) return
  await rm(stamp, { force: true })
  await Bun.$`bun run build --outDir ${webDist} --emptyOutDir --logLevel warn`
    .cwd(root)
    .env({ ...process.env, VITE_E2E: 'true' })
  if ((await buildKey()) === key) await Bun.write(stamp, key)
}

const isBuilt = async (key: string) => {
  const built = Bun.file(stamp)
  return (
    (await built.exists()) &&
    (await built.text()) === key &&
    (await Bun.file(`${webDist}/index.html`).exists())
  )
}

const buildKey = async () => {
  const repo = `${root}/../..`
  const listed =
    await Bun.$`git ls-files --cached --others --exclude-standard -z -- . ${':!apps/web/e2e'}`
      .cwd(repo)
      .text()
  const ignored = [
    ...new Bun.Glob('apps/web/.env*').scanSync({ cwd: repo, dot: true }),
    ...new Bun.Glob(
      '{apps/web,packages/*}/node_modules/.pnpm/lock.yaml'
    ).scanSync({ cwd: repo, dot: true }),
  ]
  const paths = [...new Set([...listed.split('\0'), ...ignored])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
  const hash = new Bun.CryptoHasher('sha256')
  hash.update(
    JSON.stringify(
      Object.entries(process.env)
        .filter(([name]) => /^(VITE_|GITHUB_SHA$|NODE_ENV$)/.test(name))
        .sort(([a], [b]) => a.localeCompare(b))
    )
  )
  for (const path of paths) {
    const file = Bun.file(`${repo}/${path}`)
    const content = (await file.exists()) ? await file.bytes() : null
    hash.update(`${path}\0${content?.length ?? 'missing'}\0`)
    if (content) hash.update(content)
  }
  return hash.digest('hex')
}

await rm(results, { recursive: true, force: true })
await buildWeb()
