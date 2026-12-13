import { expect } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ExportReport } from '@trimo/agent'
import { Schema } from 'effect'
import { BlobSource, Input, MP4 } from 'mediabunny'
import {
  chooseAdded,
  gpuFlow,
  media,
  openEditor,
  project,
  root,
  webDist,
} from './support/app'
import { chromeExecutable } from './support/chrome'

const Result = Schema.fromJsonString(
  Schema.Struct({ path: Schema.String, report: ExportReport })
)
const clips = [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]

const render = async (output: string, args: string[]) => {
  const command = Bun.spawn(
    [
      'bun',
      `${root}/../mcp/src/cli.ts`,
      'render',
      '--browser',
      chromeExecutable(),
      '--web-dist',
      webDist,
      '--resolution',
      '480',
      '--timeout-seconds',
      '45',
      '--output',
      output,
      ...args,
    ],
    { stdout: 'pipe', stderr: 'pipe' }
  )
  const [exit, stdout, stderr] = await Promise.all([
    command.exited,
    new Response(command.stdout).text(),
    new Response(command.stderr).text(),
  ])
  return { exit, stdout, stderr }
}

await gpuFlow(
  'renders raw media and a saved project with the standalone render entry point',
  async (page) => {
    const profile = await mkdtemp(join(tmpdir(), 'trimo-render-e2e-'))
    try {
      await page.addInitScript(() =>
        Reflect.deleteProperty(window, 'showSaveFilePicker')
      )
      await openEditor(page)
      await chooseAdded(
        page,
        () => page.getByRole('button', { name: 'Add media' }).click(),
        clips
      )
      const state = await project(page)
      await page.getByRole('link', { name: 'Back to my videos' }).click()
      await page
        .getByRole('button', { name: `More options for ${state.name}` })
        .click()
      const requested = page.waitForEvent('download')
      await page.getByRole('menuitem', { name: 'Export project…' }).click()
      const archive = join(profile, 'trimo-test.trimo')
      await (await requested).saveAs(archive)

      const verify = async (name: string, files: string[]) => {
        const output = join(profile, name)
        const { exit, stdout, stderr } = await render(output, files)
        if (exit !== 0) throw new Error(stderr)
        const result = Schema.decodeUnknownSync(Result)(stdout)
        const file = Bun.file(output)
        expect(result).toMatchObject({
          path: output,
          report: {
            container: 'mp4',
            sizeBytes: file.size,
            video: { codec: 'avc' },
          },
        })
        const input = new Input({
          formats: [MP4],
          source: new BlobSource(file),
        })
        try {
          expect(result.report.durationUs).toBe(
            Math.round((await input.computeDuration()) * 1e6)
          )
          expect(result.report.durationUs).toBe(8_000_000)
        } finally {
          input.dispose()
        }
      }
      await verify('raw.mp4', clips)
      await verify('archive.mp4', [archive])
      const refused = await render(join(profile, 'refused.mp4'), [
        '--fps',
        '25',
        ...clips,
      ])
      expect(refused.exit).not.toBe(0)
      expect(refused.stderr).toContain('Choose one of 24, 30 fps')
      const tooLarge = await render(join(profile, 'too-large.mp4'), [
        '--resolution',
        '2160',
        ...clips,
      ])
      expect(tooLarge.exit).not.toBe(0)
      expect(tooLarge.stderr).toContain(
        'This project cannot export at 2160p. Choose one of 480, 720, 1080'
      )
      expect(await Bun.file(join(profile, 'too-large.mp4')).exists()).toBe(
        false
      )
    } finally {
      await rm(profile, { recursive: true, force: true })
    }
  },
  { timeoutMs: 120_000 }
)
