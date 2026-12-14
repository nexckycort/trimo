/* oxlint-disable trimo-colors/no-hard-coded-colors -- The MCP tools take hex colors and the key colors are asserted by value. */
import { expect } from 'bun:test'
import { chmod, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import type { Page } from 'playwright'
import { expectProject, flow, media, project } from './support/app'
import { pairAgent, startMcp } from './support/mcp'

const last = <T>(items: readonly T[]) => {
  const item = items.at(-1)
  if (item === undefined) throw new Error('Nothing was added')
  return item
}

const assetOf = (
  current: Awaited<ReturnType<typeof project>>,
  overlay: { assetId: string }
) => {
  const asset = current.assets[overlay.assetId]
  if (!asset) throw new Error('The overlay has no asset')
  return asset
}

const withoutFfmpeg = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trimo-no-ffmpeg-'))
  const log = join(dir, 'calls.log')
  await Promise.all(
    ['ffmpeg', 'ffprobe'].map(async (name) => {
      const path = join(dir, name)
      await writeFile(path, `#!/bin/sh\necho "$0 $*" >> ${log}\nexit 127\n`)
      await chmod(path, 0o755)
    })
  )
  return {
    path: `${dir}${delimiter}${process.env.PATH ?? ''}`,
    calls: async () => (await readdir(dir)).includes('calls.log'),
    remove: () => rm(dir, { recursive: true, force: true }),
  }
}

const visualizerFrame = (page: Page, uri: string, atSeconds: number) =>
  page.evaluate(
    async ([name, at]) => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('media')
      const file = await (
        await folder.getFileHandle(name.slice('media/'.length))
      ).getFile()
      const video = document.createElement('video')
      video.muted = true
      video.src = URL.createObjectURL(file)
      await new Promise((resolve, reject) => {
        video.addEventListener('loadeddata', resolve, { once: true })
        video.addEventListener(
          'error',
          () => reject(new Error('The visualizer did not decode')),
          { once: true }
        )
      })
      const presented = new Promise((resolve) => {
        video.requestVideoFrameCallback(resolve)
      })
      video.currentTime = at
      await new Promise((resolve) => {
        video.addEventListener('seeked', resolve, { once: true })
      })
      await presented
      const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight)
      const context = canvas.getContext('2d')!
      context.drawImage(video, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      let key = 0
      let foreground = 0
      let magenta = 0
      for (let index = 0; index < data.length; index += 4) {
        const r = data[index] ?? 0
        const g = data[index + 1] ?? 0
        const b = data[index + 2] ?? 0
        if (g > 200 && r < 60 && b < 60) key++
        if (r > 200 && g > 120 && g < 220 && b < 140) foreground++
        if (r > 200 && b > 200 && g < 60) magenta++
      }
      URL.revokeObjectURL(video.src)
      return {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration,
        key,
        foreground,
        magenta,
      }
    },
    [uri, atSeconds] as const
  )

flow(
  'agent adds a route graphic, a vector scene and audio visualizers with no ffmpeg available',
  async (page) => {
    const noFfmpeg = await withoutFfmpeg()
    const mcp = startMcp({ PATH: noFfmpeg.path })
    try {
      await pairAgent(page, mcp)
      await mcp.tool('create_project', { name: 'Motion without ffmpeg' })
      await page.waitForURL(/\/editor\//)
      await mcp.tool('import_media', { paths: [`${media}/trimo-e2e-a.mp4`] })
      await expectProject(page, (p) => p.clips.length === 1, 'imported fixture')

      await mcp.tool('add_motion_graphic', {
        preset: 'route',
        title: 'Ride',
        startUs: 0,
        durationUs: 3_000_000,
        points: [
          { x: 0.1, y: 0.8 },
          { x: 0.4, y: 0.3 },
          { x: 0.9, y: 0.6 },
        ],
      })
      const route = await project(page)
      expect(route.overlays).toHaveLength(2)
      expect(route.texts).toHaveLength(1)
      expect(
        route.overlays.map((overlay) => route.assets[overlay.assetId])
      ).toEqual([
        expect.objectContaining({ kind: 'image', width: 512, height: 512 }),
        expect.objectContaining({ kind: 'image', width: 512, height: 512 }),
      ])
      console.log('ok: the route and its marker are transparent PNG overlays')

      await mcp.tool('add_vector_scene', {
        startUs: 0,
        durationUs: 2_000_000,
        layers: [
          {
            shape: 'ring',
            color: '#4aa3ff',
            frames: [
              {
                offsetUs: 0,
                x: 0.3,
                y: 0.5,
                scale: 0.3,
                rotation: 0,
                opacity: 0,
              },
              {
                offsetUs: 1_000_000,
                x: 0.5,
                y: 0.5,
                scale: 0.5,
                rotation: 45,
                opacity: 1,
              },
            ],
          },
        ],
      })
      await expectProject(
        page,
        (p) => p.overlays.length === 3,
        'the ring overlay'
      )

      await mcp.tool('add_audio_visualizer', {
        path: `${media}/trimo-e2e-a.mp4`,
        startUs: 500_000,
        durationUs: 2_000_000,
        mode: 'spectrum',
        color: '#ffb454',
        fps: 30,
      })
      expect(
        mcp.progress.some(
          (event) => event.message === 'Rendering the audio visualizer'
        )
      ).toBe(true)
      const withSpectrum = await project(page)
      const spectrum = last(withSpectrum.overlays)
      expect(spectrum).toMatchObject({
        startUs: 500_000,
        outUs: 2_000_000,
        chroma: expect.objectContaining({ color: '#00ff00' }),
      })
      const spectrumAsset = assetOf(withSpectrum, spectrum)
      expect(spectrumAsset).toMatchObject({
        kind: 'video',
        width: 640,
        height: 360,
      })
      expect(spectrumAsset.durationUs).toBeGreaterThanOrEqual(2_000_000)
      const frame = await visualizerFrame(page, spectrumAsset.uri, 1)
      expect([frame.width, frame.height]).toEqual([640, 360])
      expect(frame.duration).toBeGreaterThanOrEqual(2)
      expect(frame.key).toBeGreaterThan(100_000)
      expect(frame.foreground).toBeGreaterThan(200)
      console.log(`ok: spectrum frame decodes (${JSON.stringify(frame)})`)

      await mcp.tool('add_audio_visualizer', {
        path: `${media}/trimo-e2e-a.mp4`,
        startUs: 0,
        durationUs: 1_033_000,
        sourceStartUs: 1_000_000,
        mode: 'waveform',
        color: '#00ff00',
      })
      const withWaveform = await project(page)
      const waveform = last(withWaveform.overlays)
      expect(waveform.chroma).toMatchObject({ color: '#ff00ff' })
      const waveformFrame = await visualizerFrame(
        page,
        assetOf(withWaveform, waveform).uri,
        0.5
      )
      expect(waveformFrame.magenta).toBeGreaterThan(100_000)
      expect(waveformFrame.key).toBeGreaterThan(500)
      console.log(
        'ok: waveform renders with a magenta key for a green foreground'
      )

      await expect(
        mcp.tool('add_audio_visualizer', {
          path: `${media}/trimo-e2e-logo.png`,
          startUs: 0,
          durationUs: 1_000_000,
        })
      ).rejects.toThrow(/audio or video/)
      expect(await noFfmpeg.calls()).toBe(false)
      console.log('ok: nothing tried to run ffmpeg or ffprobe')
    } finally {
      await mcp.stop()
      await noFfmpeg.remove()
    }
  },
  { timeoutMs: 180_000 }
)
