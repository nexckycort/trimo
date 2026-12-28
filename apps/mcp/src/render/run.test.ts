import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmod, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const context = { dir: '' }

beforeEach(async () => {
  context.dir = await mkdtemp(join(tmpdir(), 'trimo-render-run-'))
  await mkdir(join(context.dir, 'tmp'))
  await Bun.write(join(context.dir, 'render.html'), '')
  await Bun.write(join(context.dir, 'video.mp4'), 'source bytes')
})

afterEach(async () => {
  const pid = await helperPid().catch(() => null)
  if (pid && isRunning(pid)) process.kill(pid, 'SIGKILL')
  await rm(context.dir, { recursive: true, force: true })
})

test('returns the render while a helper of the browser still holds its stderr', async () => {
  const result = await renderWith(`
    const url = new URL(process.argv.at(-1))
    const headers = { Authorization: 'Bearer ' + url.hash.slice(1) }
    await fetch(new URL('/output', url), { method: 'PUT', headers, body: 'render bytes' })
    const report = { container: 'mp4', mime: 'video/mp4', durationUs: 1, sizeBytes: 12, averageBitrate: null, video: null, audio: null }
    await fetch(new URL('/events', url), { method: 'POST', headers, body: JSON.stringify({ type: 'complete', report }) })
    await Bun.sleep(60_000)
  `)
  expect(isRunning(await helperPid())).toBe(true)
  expect(result.exit).toBe(0)
  expect(await Bun.file(join(context.dir, 'output.mp4')).text()).toBe(
    'render bytes'
  )
  expect(await readdir(join(context.dir, 'tmp'))).toEqual([])
})

test('reports why the browser failed while a helper still holds its stderr', async () => {
  const result = await renderWith(`
    await Bun.write(Bun.stderr, 'No usable sandbox')
    process.exit(3)
  `)
  expect(isRunning(await helperPid())).toBe(true)
  expect(result.exit).toBe(1)
  expect(result.stderr).toContain(
    'Chromium exited before rendering (3). No usable sandbox'
  )
  expect(await readdir(join(context.dir, 'tmp'))).toEqual([])
})

const renderWith = async (script: string) => {
  const browser = join(context.dir, 'browser')
  await Bun.write(
    browser,
    `#!${process.execPath}
    const helper = Bun.spawn([process.execPath, '-e', 'await Bun.sleep(60_000)'], { stdio: ['ignore', 'ignore', 'inherit'] })
    helper.unref()
    await Bun.write(${JSON.stringify(join(context.dir, 'helper.pid'))}, String(helper.pid))
    ${script}`
  )
  await chmod(browser, 0o755)
  const command = Bun.spawn(
    [
      process.execPath,
      join(import.meta.dir, '../cli.ts'),
      'render',
      '--browser',
      browser,
      '--web-dist',
      context.dir,
      '--output',
      join(context.dir, 'output.mp4'),
      join(context.dir, 'video.mp4'),
    ],
    {
      env: { ...process.env, TMPDIR: join(context.dir, 'tmp') },
      stdout: 'ignore',
      stderr: 'pipe',
    }
  )
  const [exit, stderr] = await Promise.all([
    command.exited,
    new Response(command.stderr).text(),
  ])
  return { exit, stderr }
}

const helperPid = async () =>
  Number(await Bun.file(join(context.dir, 'helper.pid')).text())

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
