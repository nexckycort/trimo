import { expect } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Schema } from 'effect'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import {
  expectProject,
  flow,
  gpuFlow,
  history,
  media,
  movePlayhead,
  until,
} from './support/app'
import { pairAgent, startMcp } from './support/mcp'

flow('an agent imports clips and edits them as one undo step', async (page) => {
  const mcp = startMcp()
  try {
    await mcp.initialize()
    const pairing = await mcp.tool('connect', { open: false, wait: false })
    const code = Schema.decodeUnknownSync(
      Schema.Struct({ pairingCode: Schema.String })
    )(pairing.value).pairingCode
    await page.goto(`/#agent=${code}`)
    const consent = page.getByRole('alertdialog')
    await consent.waitFor()
    await consent.getByRole('button', { name: 'Connect', exact: true }).click()
    const connection = await mcp.tool('connect', {
      open: false,
      timeoutMs: 20_000,
    })
    expect(connection.value.connected).toBe(true)
    await page.getByText('Agent connected', { exact: true }).waitFor()

    expect(connection.value.access).toEqual({
      read: true,
      edit: false,
      export: false,
    })
    await mcp.tool('get_state')
    await expect(
      mcp.tool('create_project', { name: 'Denied' })
    ).rejects.toThrow('permission_denied')
    await page.getByRole('checkbox', { name: 'Allow edits' }).check()
    await mcp.tool('create_project', { name: 'Agent e2e' })
    await page.waitForURL(/\/editor\//)
    const imported = await mcp.tool('import_media', {
      paths: [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`],
    })
    await expectProject(
      page,
      (project) => project.clips.length === 2,
      'imported two clips'
    )
    const assets = Schema.decodeUnknownSync(
      Schema.Array(Schema.Struct({ assetId: Schema.String }))
    )(imported.value.assets)
    const source = await mcp.tool('preview_frame', {
      assetId: assets[0]?.assetId,
      timesUs: ['3s', '1s', '2s'],
      maxSize: 512,
    })
    expect(source.images).toHaveLength(1)
    expect(source.value).toMatchObject({
      frames: [
        { requestedUs: 1_000_000, timeUs: expect.any(Number) },
        { requestedUs: 2_000_000, timeUs: expect.any(Number) },
        { requestedUs: 3_000_000, timeUs: expect.any(Number) },
      ],
    })
    const analyzed = await mcp.tool('analyze_media', {
      assetId: assets[0]?.assetId,
      endUs: '2s',
    })
    expect(analyzed.value).toMatchObject({
      endUs: 2_000_000,
      cached: false,
      shots: { sampledFrames: expect.any(Number), cuts: expect.any(Array) },
      audio: {
        samples: expect.any(Number),
        rmsDbfs: expect.any(Number),
        integratedLufs: expect.any(Number),
        samplePeakDbfs: expect.any(Number),
        silence: expect.any(Array),
        beatsUs: expect.any(Array),
      },
    })
    expect(
      (
        await mcp.tool('analyze_media', {
          assetId: assets[0]?.assetId,
          endUs: '2s',
        })
      ).value.cached
    ).toBe(true)
    await mcp.tool('set_canvas', { ratio: '16:9' })
    await expectProject(
      page,
      (project) =>
        project.canvas.width === 1920 && project.canvas.height === 1080,
      'prepared a distinct canvas ratio'
    )
    await mcp.tool('save_checkpoint', { name: 'Original arrangement' })
    const before = await history(page)
    const revision = (await mcp.tool('get_state')).value.revision
    const draft = await mcp.tool('apply_edits', {
      dryRun: true,
      ifRevision: revision,
      edits: [{ op: 'add_clip', media: { path: `${media}/trimo-e2e-a.mp4` } }],
    })
    expect(draft.value).toMatchObject({
      dryRun: true,
      changed: true,
      revision,
      proposal: {
        clips: [expect.any(Object), expect.any(Object), expect.any(Object)],
      },
    })
    expect(
      await page.evaluate(async () => {
        const pending = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle('agent-dry-run')
        const tabs = await Array.fromAsync(pending.keys())
        return Promise.all(
          tabs.map(async (tab) =>
            Array.fromAsync((await pending.getDirectoryHandle(tab)).keys())
          )
        )
      })
    ).toEqual([[]])
    expect((await mcp.tool('get_state')).value.revision).toBe(revision)
    expect(await history(page)).toEqual(before)
    const editResult = await mcp.tool('apply_edits', {
      edits: [
        { op: 'split_clip', atUs: 2_000_000 },
        {
          op: 'set_transition',
          clipId: '*',
          transition: { kind: 'wipe' },
        },
        { op: 'add_text', text: 'Agent title', startUs: 0, endUs: 2_000_000 },
        { op: 'set_clip_look', clipId: '*', filter: 'vivid' },
        { op: 'set_canvas', ratio: '9:16' },
      ],
    })
    expect(editResult.value).toMatchObject({
      state: { revision: expect.any(Number) },
    })
    await expectProject(
      page,
      (project) =>
        project.clips.length === 3 &&
        project.clips[0]?.transition?.kind === 'wipe' &&
        project.texts.length === 1 &&
        project.clips.every((clip) => clip.filter === 'vivid') &&
        project.canvas.width === 1080 &&
        project.canvas.height === 1920,
      'applied one edit batch'
    )
    expect((await history(page)).steps).toBe(before.steps + 1)
    await mcp.tool('undo')
    await expectProject(
      page,
      (project) => project.clips.length === 2 && project.texts.length === 0,
      'undid the edit batch'
    )

    const current = decodeState(
      (await mcp.tool('get_state', { detail: 'summary' })).value
    )
    const [first, second] = current.project.clips
    if (!first || !second) throw new Error('The project needs two clips')
    const dryTimeline = await mcp.tool('set_timeline', {
      dryRun: true,
      timeline: { clips: [{ id: second.id }, { id: first.id }] },
    })
    expect(dryTimeline.value).toMatchObject({
      dryRun: true,
      proposal: { clips: [{ id: second.id }, { id: first.id }] },
    })
    expect(decodeState((await mcp.tool('get_state')).value)).toEqual(current)
    await mcp.tool('set_timeline', {
      timeline: {
        clips: [
          { id: second.id, inUs: second.inUs + 100_000, outUs: second.outUs },
          { id: first.id, inUs: first.inUs, outUs: first.outUs - 100_000 },
        ],
      },
    })
    const state = decodeState((await mcp.tool('get_state')).value)
    expect(state.project.clips.map((clip) => clip.id)).toEqual([
      second.id,
      first.id,
    ])
    expect(state.project.clips[0]?.inUs).toBe(second.inUs + 100_000)
    expect(state.project.clips[1]?.outUs).toBe(first.outUs - 100_000)

    await page.reload()
    await page.getByText('Agent connected', { exact: true }).waitFor()
    const reloaded = decodeState((await mcp.tool('get_state')).value)
    expect(Array.isArray(reloaded.project.clips)).toBe(true)

    expect(
      (await mcp.tool('list_checkpoints')).value.checkpoints
    ).toMatchObject([{ name: 'Original arrangement' }])
    const beforeRestore = decodeState((await mcp.tool('get_state')).value)
    await mcp.tool('restore_checkpoint', { name: 'Original arrangement' })
    const restored = decodeState((await mcp.tool('get_state')).value)
    expect(restored.project.clips[0]?.id).toBe(first.id)
    await mcp.tool('undo')
    expect(decodeState((await mcp.tool('get_state')).value)).toEqual(
      beforeRestore
    )
    await mcp.tool('save_checkpoint', { name: 'Spare' })
    await mcp.tool('delete_checkpoint', { name: 'Spare' })
    expect(
      (await mcp.tool('list_checkpoints')).value.checkpoints
    ).toMatchObject([{ name: 'Original arrangement' }])
    await mcp.tool('create_project', { name: 'Independent project' })
    expect((await mcp.tool('list_checkpoints')).value.checkpoints).toEqual([])
    await expect(
      mcp.tool('restore_checkpoint', { name: 'Original arrangement' })
    ).rejects.toThrow('not_found')
    await page.getByRole('checkbox', { name: 'Allow edits' }).uncheck()
    await expect(mcp.tool('undo')).rejects.toThrow('permission_denied')
    await mcp.tool('get_state')
    await mcp.stop()
    await page.getByText('The agent disconnected.', { exact: true }).waitFor()
  } finally {
    await mcp.stop()
  }
})

await gpuFlow(
  'a frame capture resumes L shuttle at the same speed',
  async (page) => {
    const mcp = startMcp()
    try {
      await pairAgent(page, mcp)
      await mcp.tool('create_project', { name: 'Shuttle capture' })
      await page.waitForURL(/\/editor\//)
      await mcp.tool('import_media', {
        paths: [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`],
      })
      await movePlayhead(page, 0)
      await page.keyboard.press('l')
      await page.keyboard.press('l')
      expect(await page.evaluate(() => window.trimo.playbackRate())).toBe(2)
      const frame = await mcp.tool('preview_frame', {
        timeUs: 1_000_000,
        format: 'png',
      })
      expect(frame.images).toHaveLength(1)
      expect(await page.evaluate(() => window.trimo.playbackRate())).toBe(2)
    } finally {
      await mcp.stop()
    }
  }
)

await gpuFlow(
  'an agent exports the timeline and grabs a preview frame',
  async (page) => {
    const mcp = startMcp()
    const outputPath = join(tmpdir(), `trimo-agent-${crypto.randomUUID()}.mp4`)
    try {
      await mcp.initialize()
      const pairing = await mcp.tool('connect', {
        open: false,
        wait: false,
      })
      const code = Schema.decodeUnknownSync(
        Schema.Struct({ pairingCode: Schema.String })
      )(pairing.value).pairingCode
      await page.goto(`/#agent=${code}`)
      const consent = page.getByRole('alertdialog')
      await consent.waitFor()
      await consent.getByRole('checkbox', { name: 'Allow edits' }).check()
      await consent.getByRole('checkbox', { name: 'Allow exports' }).check()
      await consent
        .getByRole('button', { name: 'Connect', exact: true })
        .click()
      await mcp.tool('connect', { open: false, timeoutMs: 20_000 })
      await mcp.tool('create_project', { name: 'Agent GPU e2e' })
      await page.waitForURL(/\/editor\//)
      await mcp.tool('import_media', {
        paths: [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`],
      })
      await expectProject(
        page,
        (project) => project.clips.length === 2,
        'imported two clips for export'
      )
      const exported = await mcp.tool('export_video', {
        outputPath,
        resolution: 720,
        overwrite: true,
      })
      expect(mcp.progress.length).toBeGreaterThan(0)
      const output = Bun.file(outputPath)
      const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(output),
      })
      expect((await input.getPrimaryVideoTrack())?.codec).toBe('avc')
      const audio = await input.getPrimaryAudioTrack()
      expect(audio).not.toBeNull()
      expect(Math.abs((await input.computeDuration()) - 8)).toBeLessThan(0.1)
      expect(exported.value.container).toBe('mp4')
      expect(exported.value.report).toMatchObject({
        container: 'mp4',
        durationUs: Math.round((await input.computeDuration()) * 1_000_000),
        sizeBytes: output.size,
        video: {
          codec: 'avc',
          width: expect.any(Number),
          height: expect.any(Number),
          sampledFps: expect.any(Number),
        },
        audio: { codec: audio?.codec, sampleRate: audio?.sampleRate },
      })
      expect(exported.value.durationSeconds).toBeCloseTo(8, 0)
      expect(exported.value.resolution).toMatchObject({ width: 720 })
      input.dispose()

      const wavPath = outputPath.replace(/\.mp4$/, '.wav')
      const loud = await mcp.tool('export_video', {
        outputPath: wavPath,
        format: 'audio',
        audioContainer: 'wav',
        loudness: 'podcast',
        overwrite: true,
      })
      expect(loud.value.container).toBe('wav')
      const report = Schema.decodeUnknownSync(
        Schema.Struct({
          integratedLufs: Schema.Number,
          truePeakDbtp: Schema.Number,
        })
      )(loud.value.loudness)
      expect(Math.abs(report.integratedLufs + 16)).toBeLessThan(0.7)
      expect(report.truePeakDbtp).toBeLessThanOrEqual(-0.9)
      expect(Bun.file(wavPath).size).toBe(Number(loud.value.bytes))

      const gifPath = outputPath.replace(/\.mp4$/, '.gif')
      const gif = await mcp.tool('export_video', {
        outputPath: gifPath,
        format: 'gif',
        gifWidth: 320,
        gifFps: 10,
        overwrite: true,
      })
      expect(gif.value.container).toBe('gif')
      expect(gif.value.durationSeconds).toBeCloseTo(8, 0)
      expect(
        String.fromCharCode(
          ...new Uint8Array(await Bun.file(gifPath).slice(0, 6).arrayBuffer())
        )
      ).toBe('GIF89a')

      const limited = await mcp.tool('export_video', {
        outputPath: join(tmpdir(), `trimo-agent-${crypto.randomUUID()}.mp4`),
        resolution: 720,
        maxSizeMb: 1.5,
      })
      expect(limited.value.bytes).toBeLessThanOrEqual(1_500_000)
      expect(limited.value.maxSize).toMatchObject({ megabytes: 1.5, met: true })

      await movePlayhead(page, 3_000_000)
      const frame = await mcp.tool('preview_frame', {
        timeUs: 1_000_000,
        format: 'png',
      })
      expect(frame.images.length).toBe(1)
      await until(
        () => page.evaluate(() => window.trimo.playheadUs()),
        (timeUs) => timeUs === 3_000_000,
        'kept the playhead where the user left it'
      )
      await page.evaluate(() => {
        const stop = window.trimo.onPlayhead((timeUs) => {
          if (timeUs !== 1_000_000) return
          stop()
          setTimeout(() => window.trimo.movePlayhead(2_000_000))
        })
      })
      await mcp.tool('preview_frame', { timeUs: 1_000_000, format: 'png' })
      await until(
        () => page.evaluate(() => window.trimo.playheadUs()),
        (timeUs) => timeUs === 2_000_000,
        'kept the playhead the user moved while the frame rendered'
      )
      const preview = page.getByRole('region', { name: 'Preview' })
      await movePlayhead(page, 0)
      await preview.getByRole('button', { name: 'Play' }).click()
      await preview.getByRole('button', { name: 'Pause' }).waitFor()
      await mcp.tool('preview_frame', { timeUs: 6_000_000, format: 'png' })
      await preview.getByRole('button', { name: 'Pause' }).waitFor()
      expect(await page.evaluate(() => window.trimo.playheadUs())).toBeLessThan(
        6_000_000
      )
      await mcp.tool('preview_frame', { format: 'png' })
      await preview
        .getByRole('button', { name: 'Pause' })
        .waitFor({ timeout: 5_000 })
      const luma = await page.evaluate(async (base64) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${base64}`)).blob()
        )
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const context = canvas.getContext('2d', { willReadFrequently: true })!
        context.drawImage(bitmap, 0, 0)
        const pixels = context.getImageData(
          0,
          0,
          bitmap.width,
          bitmap.height
        ).data
        return (
          pixels.reduce(
            (sum, value, index) => (index % 4 === 3 ? sum : sum + value),
            0
          ) /
          ((pixels.length / 4) * 3)
        )
      }, frame.images[0])
      expect(luma).toBeGreaterThan(5)
      await mcp.tool('apply_edits', {
        edits: [
          { op: 'set_canvas', ratio: '9:16' },
          {
            op: 'add_text',
            id: 'lower-title',
            text: 'Lower title',
            startUs: 0,
            endUs: '2s',
            x: 0.4,
            y: 0.91,
          },
        ],
      })
      const social = await mcp.tool('preview_frame', {
        timeUs: '1s',
        socialLayout: 'reels',
      })
      expect(social.images).toHaveLength(1)
      expect(social.value).toMatchObject({
        social: {
          layout: 'reels',
          warnings: [{ textId: 'lower-title', area: 'caption' }],
        },
      })

      const sheet = await mcp.tool('contact_sheet', {
        startUs: 500_000,
        endUs: 2_000_000,
        frames: 3,
        maxSize: 160,
      })
      expect(sheet.images.length).toBe(1)
      const cached = await mcp.tool('contact_sheet', {
        startUs: 500_000,
        endUs: 2_000_000,
        frames: 3,
        maxSize: 160,
      })
      expect(cached.value.samples).toEqual(
        expect.arrayContaining([expect.objectContaining({ cached: true })])
      )
      await mcp.tool('save_checkpoint', { name: 'before' })
      await mcp.tool('add_feedback', {
        text: 'Review this moment',
        timeUs: 1_000_000,
        region: { x: 0.2, y: 0.2, width: 0.3, height: 0.3 },
      })
      await mcp.tool('add_text', {
        text: 'New title',
        startUs: 0,
        endUs: 1_000_000,
      })
      await mcp.tool('save_checkpoint', { name: 'after' })
      const diff = await mcp.tool('compare_revisions', {
        before: 'before',
        after: 'after',
      })
      expect(diff.value).toMatchObject({
        diff: {
          groups: expect.arrayContaining([
            expect.objectContaining({
              group: 'texts',
              added: [expect.any(String)],
            }),
          ]),
        },
      })
      await mcp.tool('restore_checkpoint', { name: 'before' })
      await expectProject(
        page,
        (project) => !project.texts.some((text) => text.text === 'New title'),
        'restored checkpoint'
      )
      await mcp.tool('preview_range', {
        outputPath,
        startUs: 1_000_000,
        endUs: 2_000_000,
        overwrite: true,
        codec: 'h264',
      })
      const partial = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(Bun.file(outputPath)),
      })
      expect(Math.abs((await partial.computeDuration()) - 1)).toBeLessThan(0.15)
      partial.dispose()
      await page.reload()
      await page.getByText('Agent connected', { exact: true }).waitFor()
      expect((await mcp.tool('get_feedback')).value.feedback).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ text: 'Review this moment' }),
        ])
      )
    } finally {
      await mcp.stop()
      await Bun.file(outputPath)
        .delete()
        .catch(() => undefined)
    }
  },
  { timeoutMs: 180_000 }
)

const State = Schema.Struct({
  project: Schema.Struct({
    clips: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        inUs: Schema.Number,
        outUs: Schema.Number,
      })
    ),
  }),
})

const decodeState = (value: unknown) => Schema.decodeUnknownSync(State)(value)
