import { type Device, test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, appData, PACKAGE } from './support/adb.ts'
import { openSeededProject } from './support/saved-project.ts'

type Saved = {
  id: string
  updatedAt: number
  assets: Record<string, { durationUs: number }>
  clips: { inUs: number; outUs: number }[]
}

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
})

test('a project saved with fractional durations opens again', async ({
  app,
  device,
  screen,
}) => {
  const { file, project } = savedProject(device)
  write(device, file, withFractions(project))
  await app.open()
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:08$/, {
    timeout: 30_000,
  })
})

test('the edits of a rejected save come back when the project opens', async ({
  app,
  device,
  screen,
}) => {
  const { file, project } = savedProject(device)
  const [first] = project.clips
  if (!first) throw new Error('The seeded project has no clips')
  appData(device, `cp -p ${file} ${file}.tmp && chcon -R $(stat -c %C .) files`)
  write(
    device,
    `${file}.tmp`,
    withFractions({
      ...project,
      updatedAt: project.updatedAt + 1000,
      clips: [first],
    })
  )
  const seconds = Math.floor((first.outUs - first.inUs) / 1_000_000)
  expect(seconds).toBeLessThan(8)
  await app.open()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    new RegExp(` / 00:0${seconds}$`),
    { timeout: 30_000 }
  )
})

const withFractions = (project: Saved): Saved => ({
  ...project,
  assets: Object.fromEntries(
    Object.entries(project.assets).map(([id, asset]) => [
      id,
      { ...asset, durationUs: asset.durationUs + 0.333 },
    ])
  ),
})

const savedProject = (device: Device) => {
  const file = appData(device, 'ls files/projects/*.json')
  const project: Saved = JSON.parse(appData(device, `cat ${file}`))
  return { file, project }
}

const write = (device: Device, file: string, project: Saved) =>
  appData(
    device,
    `echo ${Buffer.from(JSON.stringify(project)).toString('base64')} | base64 -d > ${file}`
  )
