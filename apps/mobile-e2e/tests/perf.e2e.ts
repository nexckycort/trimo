import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { createProject, freshApp } from './support/app.ts'

const BUDGETS = { coldStartMs: 1500, openProjectMs: 500 }

test('reports cold start and project open times against the budgets', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByRole('heading', 'My videos')).toBeVisible()

  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  const launched = Date.now()
  const launch = adb(
    device,
    'shell',
    'am',
    'start',
    '-W',
    '-n',
    `${PACKAGE}/.MainActivity`
  )
  await expect(screen.getByRole('heading', 'My videos')).toBeVisible({
    timeout: 30_000,
  })
  const coldStartMs = Date.now() - launched

  const opened = Date.now()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  const openProjectMs = Date.now() - opened

  const report = {
    device: device.unstable_raw.deviceId,
    firstFrameMs: Number(/TotalTime: (\d+)/.exec(launch)?.[1]),
    coldStartMs,
    openProjectMs,
    budgets: BUDGETS,
    note: 'Wall-clock times include the test driver polling the screen; read them as trends, not gates.',
  }
  const output = resolve(import.meta.dirname, '../.e2e')
  mkdirSync(output, { recursive: true })
  writeFileSync(
    resolve(output, 'perf.json'),
    `${JSON.stringify(report, null, 2)}\n`
  )
  console.log(JSON.stringify(report))
})
