import { afterEach, expect, spyOn, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Schema } from 'effect'
import { createSession } from '../bridge/session.js'
import { createVisualizerTool } from './audio-visualizer.js'

const directories: string[] = []
afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true }))
  )
})

const source = async (name: string) => {
  const directory = await mkdtemp(join(tmpdir(), 'trimo-visualizer-'))
  directories.push(directory)
  const path = join(directory, name)
  await writeFile(path, Buffer.from('audio bytes'))
  return path
}

const setup = (durationUs = 10_000_000) => {
  const session = createSession(async () => 'pairing', 10)
  const calls: { command: string; params: unknown; uploads: number }[] = []
  spyOn(session, 'call').mockImplementation(
    async (command, params, options) => {
      calls.push({ command, params, uploads: options?.uploads?.length ?? 0 })
      if (command === 'state.get')
        return {
          revision: 7,
          project: { durationUs, canvas: { width: 1920, height: 1080 } },
        }
      return { revision: 8 }
    }
  )
  const tool = createVisualizerTool(session)
  const run = (input: unknown) =>
    tool.run(Schema.decodeUnknownSync(tool.input)(input), {})
  return { calls, run }
}

test('asks the editor to render the visualizer with defaults and the audio as a single upload', async () => {
  const { calls, run } = setup()
  const path = await source('music.wav')
  await run({ path, startUs: 1_000_000, durationUs: 3_000_000 })
  const job = calls.find((call) => call.command === 'jobs.visualizer')
  expect(job?.uploads).toBe(1)
  expect(job?.params).toEqual({
    options: {
      startUs: 1_000_000,
      durationUs: 3_000_000,
      sourceStartUs: 0,
      mode: 'spectrum',
      color: '#ffb454',
      fps: 30,
      x: 0.5,
      y: 0.78,
      scale: 0.8,
      ifRevision: 7,
    },
    uploads: [
      expect.objectContaining({
        name: 'music.wav',
        mime: expect.any(String),
        size: 11,
      }),
    ],
  })
})

test('rejects what the editor could not render before uploading anything', async () => {
  const { calls, run } = setup()
  const path = await source('music.wav')
  const base = { path, startUs: 0, durationUs: 3_000_000 }
  await expect(run({ ...base, startUs: 9_000_000 })).rejects.toMatchObject({
    code: 'bad_request',
  })
  await expect(run({ ...base, durationUs: 100_000 })).rejects.toMatchObject({
    code: 'bad_request',
  })
  await expect(run({ ...base, fps: 120 })).rejects.toMatchObject({
    code: 'bad_request',
  })
  await expect(run({ ...base, scale: 9 })).rejects.toMatchObject({
    code: 'bad_request',
  })
  await expect(
    run({ ...base, path: await source('picture.png') })
  ).rejects.toMatchObject({
    code: 'unsupported_media',
  })
  expect(calls.some((call) => call.command === 'jobs.visualizer')).toBe(false)
})
