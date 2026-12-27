import { expect, mock, spyOn, test } from 'bun:test'

Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { language: 'en', gpu: undefined },
})
Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: { addEventListener: () => undefined, visibilityState: 'visible' },
})
Object.defineProperty(globalThis, 'location', {
  configurable: true,
  value: { pathname: '/' },
})

mock.module('@/editor/stickers/stickers', () => ({
  STICKERS: [{ name: 'star' }],
  stickerMedia: async () => null,
  stickerAsset: () => ({
    id: 'sticker-star',
    uri: 'media/sticker-star.png',
    kind: 'image',
    durationUs: 0,
    width: 512,
    height: 512,
  }),
}))
mock.module('@/editor/text/fonts', () => ({ TEXT_FONTS: [{ id: 'System' }] }))
mock.module('@/i18n/strings', () => ({ language: 'en', strings: {} }))
mock.module('sonner', () => ({
  toast: Object.assign(() => undefined, {
    dismiss: () => undefined,
    error: () => undefined,
    loading: () => undefined,
    success: () => undefined,
  }),
}))

const [{ STICKERS }, { TEXT_FONTS }, { commandHandlers }] = await Promise.all([
  import('@/editor/stickers/stickers'),
  import('@/editor/text/fonts'),
  import('./registry'),
])

test('advertises and serves real editor capabilities', async () => {
  expect(Object.keys(commandHandlers)).toContain('capabilities.get')
  const result = await commandHandlers['capabilities.get']()
  expect(result).toMatchObject({
    fonts: TEXT_FONTS.map((font) => font.id),
    stickers: STICKERS.map((sticker) => sticker.name),
    gpu: expect.any(Boolean),
    limits: {
      speed: { min: expect.any(Number), max: expect.any(Number) },
      textSize: { min: expect.any(Number), max: expect.any(Number) },
      transitionUs: expect.any(Number),
      audioTracks: expect.any(Number),
    },
  })
})

test('rejects a stale edit after asynchronous media preparation', async () => {
  const { edit, editorStore } = await import('@/editor/editor-store')
  const { currentRevision } = await import('../revision')
  const media = await import('./media')
  const upload =
    Promise.withResolvers<Awaited<ReturnType<typeof media.importUploads>>>()
  const prepare = spyOn(media, 'importUploads').mockReturnValue(upload.promise)
  const original = editorStore.state
  try {
    edit((project) => ({ ...project, id: 'open' }))
    const pending = commandHandlers['edit.apply'](
      {
        ops: [{ op: 'set_canvas', ratio: '1:1' }],
        ifRevision: currentRevision(),
        returnState: false,
      },
      {
        requestId: 'edit',
        signal: new AbortController().signal,
        progress: () => undefined,
      }
    )
    edit((project) => ({ ...project, name: 'Manual change' }))
    expect(prepare).toHaveBeenCalledTimes(1)
    upload.resolve([])
    const afterManualEdit = editorStore.state
    await expect(Promise.resolve(pending)).rejects.toMatchObject({
      code: 'stale_state',
    })
    expect(editorStore.state).toBe(afterManualEdit)
  } finally {
    prepare.mockRestore()
    editorStore.setState(() => original)
  }
})

test('keeps an imported original that an undo removed while it loaded', async () => {
  const { edit, editorStore, redoEdit, undoEdit } =
    await import('@/editor/editor-store')
  const { mediaStore } = await import('@/media/media-store')
  const media = await import('./media')
  const opfs = await import('@/storage/opfs')
  const asset = {
    id: 'imported',
    uri: 'media/source.mp4',
    kind: 'video' as const,
    durationUs: 1_000_000,
    width: 1920,
    height: 1080,
  }
  const prepare = spyOn(media, 'importUploads').mockResolvedValue([asset])
  const remove = spyOn(opfs, 'removeFile').mockResolvedValue(undefined)
  const original = editorStore.state
  const originalMedia = mediaStore.state
  try {
    edit((project) => ({ ...project, id: 'open' }))
    const committed = new Promise<void>((resolve) => {
      const subscription = editorStore.subscribe(() => {
        if (!('imported' in editorStore.state.history.present.assets)) return
        subscription.unsubscribe()
        resolve()
      })
    })
    const pending = commandHandlers['edit.apply'](
      {
        ops: [{ op: 'add_clip', media: { upload: 0 } }],
        returnState: false,
      },
      {
        requestId: 'import',
        signal: new AbortController().signal,
        progress: () => undefined,
      }
    )
    await committed
    undoEdit()
    mediaStore.setState((state) => ({
      ...state,
      missing: { ...state.missing, imported: true },
    }))
    await pending
    redoEdit()
    expect(editorStore.state.history.present.assets.imported).toEqual(asset)
    expect(remove).not.toHaveBeenCalled()
  } finally {
    prepare.mockRestore()
    remove.mockRestore()
    editorStore.setState(() => original)
    mediaStore.setState(() => originalMedia)
  }
})

test('rejects a freeze frame pinned to an older revision', async () => {
  const { edit, editorStore } = await import('@/editor/editor-store')
  const { currentRevision } = await import('../revision')
  const original = editorStore.state
  try {
    edit((project) => ({ ...project, id: 'open' }))
    const pinned = currentRevision()
    edit((project) => ({ ...project, name: 'Manual change' }))
    await expect(
      Promise.resolve(
        commandHandlers['jobs.freeze'](
          { atUs: 0, ifRevision: pinned },
          {
            requestId: 'freeze',
            signal: new AbortController().signal,
            progress: () => undefined,
          }
        )
      )
    ).rejects.toMatchObject({ code: 'stale_state' })
  } finally {
    editorStore.setState(() => original)
  }
})

test('a frame capture at another time puts the playhead back', async () => {
  const playback = await import('@/editor/playback')
  const { previewCanvas } = await import('@/editor/preview-surface')
  const userPlayhead = spyOn(playback, 'playheadUs').mockReturnValue(1_234)
  const render = spyOn(playback, 'renderedFrame').mockResolvedValue(null)
  const seek = spyOn(playback, 'seekPlayback').mockReturnValue(undefined)
  const original = previewCanvas.current
  Reflect.set(previewCanvas, 'current', { width: 1920, height: 1080 })
  try {
    await expect(
      Promise.resolve(
        commandHandlers['frame.capture'](
          { timeUs: 5_000_000, maxSize: 640, format: 'jpeg' },
          {
            requestId: 'frame',
            signal: new AbortController().signal,
            progress: () => undefined,
          }
        )
      )
    ).rejects.toMatchObject({ code: 'preview_unavailable' })
    expect(render).toHaveBeenCalledWith(5_000_000, 5_000, false)
    expect(seek).toHaveBeenLastCalledWith(1_234)
  } finally {
    userPlayhead.mockRestore()
    render.mockRestore()
    seek.mockRestore()
    previewCanvas.current = original
  }
})

test('a dry run reports the revision it evaluated', async () => {
  const { edit, editorStore } = await import('@/editor/editor-store')
  const { currentRevision } = await import('../revision')
  const media = await import('./media')
  const opfs = await import('@/storage/opfs')
  const prepare = spyOn(media, 'importUploads').mockResolvedValue([
    {
      id: 'staged',
      uri: 'agent-dry-run/staged.mp4',
      kind: 'video',
      durationUs: 1_000_000,
      width: 1920,
      height: 1080,
    },
  ])
  const remove = spyOn(opfs, 'removeFile').mockImplementation(async () => {
    edit((project) => ({ ...project, name: 'Edited during cleanup' }))
  })
  const original = editorStore.state
  try {
    edit((project) => ({ ...project, id: 'open' }))
    const evaluated = currentRevision()
    const result = await commandHandlers['edit.apply'](
      {
        ops: [{ op: 'add_clip', media: { upload: 0 } }],
        dryRun: true,
        returnState: false,
      },
      {
        requestId: 'dry',
        signal: new AbortController().signal,
        progress: () => undefined,
      }
    )
    expect(remove).toHaveBeenCalled()
    expect(currentRevision()).toBe(evaluated + 1)
    expect(result).toMatchObject({
      dryRun: true,
      revision: evaluated,
      changes: {
        groups: [{ group: 'clips', added: [expect.any(String)] }],
        addedAssets: ['staged'],
        removedAssets: [],
      },
    })
  } finally {
    prepare.mockRestore()
    remove.mockRestore()
    editorStore.setState(() => original)
  }
})

test('rejects a project change while inspection waits for media', async () => {
  const { edit, editorStore } = await import('@/editor/editor-store')
  const { sampleFrames } = await import('../iteration/frames')
  const original = editorStore.state
  try {
    edit((project) => ({ ...project, id: 'first' }))
    const pending = sampleFrames(
      { startUs: 0, endUs: 1_000_000 },
      {
        requestId: 'inspection',
        signal: new AbortController().signal,
        progress: () => undefined,
      }
    )
    edit((project) => ({ ...project, id: 'second' }))
    await expect(pending).rejects.toMatchObject({ code: 'stale_state' })
  } finally {
    editorStore.setState(() => original)
  }
})

test('detects a mixed stereo beat even when the two channels cancel in mono', async () => {
  const engine = await import('@trimo/web-engine')
  const { inspectAudio } = await import('../iteration/audio')
  const { createProject } = await import('@trimo/core')
  const mix = spyOn(engine, 'createOfflineMix').mockReturnValue({
    read: async (pos, left, right) => {
      for (let i = 0; i < left.length; i++) {
        left[i] = pos + i >= 33_600 && pos + i < 34_560 ? 0.5 : 0
        right[i] = -left[i]!
      }
    },
    close: () => undefined,
  })
  try {
    const report = await inspectAudio(
      createProject({ id: 'p', name: 'test', now: 0 }),
      { startUs: 0, endUs: 1_000_000 },
      {
        requestId: 'audio',
        signal: new AbortController().signal,
        progress: () => undefined,
      }
    )
    expect(report.beatsUs).toEqual([700_000])
  } finally {
    mix.mockRestore()
  }
})

test('keeps the visualizer for redo when undo runs during source cleanup', async () => {
  const { media } = await import('@trimo/theme')
  const { edit, editorStore, redoEdit, undoEdit } =
    await import('@/editor/editor-store')
  const engine = await import('@trimo/web-engine')
  const uploads = await import('./media')
  const opfs = await import('@/storage/opfs')
  const asset = {
    id: 'rendered',
    uri: 'media/rendered.mp4',
    kind: 'video' as const,
    durationUs: 1_000_000,
    width: 640,
    height: 360,
  }
  const render = spyOn(engine, 'createAudioVisualizer').mockResolvedValue(asset)
  const receive = spyOn(uploads, 'receiveSource').mockResolvedValue({
    id: crypto.randomUUID(),
    file: new File([], 'source.wav'),
    remove: async () => {
      undoEdit()
    },
  })
  const remove = spyOn(opfs, 'removeFile').mockResolvedValue(undefined)
  const original = editorStore.state
  try {
    const { threeClips } =
      await import('@/editor/timeline/fixtures.test-support')
    edit(threeClips)
    await commandHandlers['jobs.visualizer'](
      {
        uploads: [
          { stream: 1, name: 'source.wav', mime: 'audio/wav', size: 1 },
        ],
        options: {
          startUs: 0,
          sourceStartUs: 0,
          durationUs: asset.durationUs,
          mode: 'waveform',
          color: media.foreground,
          fps: 30,
          x: 0.5,
          y: 0.5,
          scale: 1,
        },
      },
      {
        requestId: 'visualizer',
        signal: new AbortController().signal,
        progress: () => undefined,
      }
    )
    expect(editorStore.state.history.present.assets.rendered).toBeUndefined()
    redoEdit()
    expect(editorStore.state.history.present.assets.rendered).toEqual(asset)
    expect(remove).not.toHaveBeenCalled()
  } finally {
    render.mockRestore()
    receive.mockRestore()
    remove.mockRestore()
    editorStore.setState(() => original)
  }
})

test('a freeze job rejects a different project even when it contains new clips', async () => {
  const { edit, editorStore } = await import('@/editor/editor-store')
  const { threeClips } = await import('@/editor/timeline/fixtures.test-support')
  const playback = await import('@/editor/playback')
  const seek = spyOn(playback, 'seekPlayback').mockReturnValue(undefined)
  const original = editorStore.state
  const freezeFrame = mock(async () => {
    edit(threeClips)
    return undefined
  })
  mock.module('@/editor/timing/tools', () => ({ freezeFrame }))
  try {
    edit((project) => ({ ...project, id: 'first' }))
    await expect(
      Promise.resolve(
        commandHandlers['jobs.freeze'](
          { atUs: 0 },
          {
            requestId: 'freeze',
            signal: new AbortController().signal,
            progress: () => undefined,
          }
        )
      )
    ).rejects.toMatchObject({ code: 'project_changed' })
    expect(freezeFrame).toHaveBeenCalledTimes(1)
  } finally {
    seek.mockRestore()
    editorStore.setState(() => original)
  }
})

test('ending an inspection preserves a manual seek during capture', async () => {
  const { editorStore, openInEditor } = await import('@/editor/editor-store')
  const { createProject } = await import('@trimo/core')
  const { NO_SAVED_STEPS } = await import('@trimo/core/undo-history')
  const previous = editorStore.state
  const playback = await import('@/editor/playback')
  const frame = await import('./frame')
  const { sampleFrames } = await import('../iteration/frames')
  const { previewCanvas } = await import('@/editor/preview-surface')
  const original = previewCanvas.current
  Reflect.set(previewCanvas, 'current', { width: 640, height: 360 })
  const pause = spyOn(playback, 'pausePlayback').mockReturnValue(undefined)
  const seek = spyOn(playback, 'seekPlayback').mockReturnValue(undefined)
  const capture = spyOn(frame, 'captureFrame').mockImplementation(async () => {
    playback.seekPlayback(900_000)
    throw new Error('interrupted')
  })
  try {
    openInEditor(
      createProject({ id: 'inspection', name: 'Test', now: 0 }),
      NO_SAVED_STEPS
    )
    await expect(
      sampleFrames(
        { startUs: 0, endUs: 1_000_000 },
        {
          requestId: 'inspection',
          signal: new AbortController().signal,
          progress: () => undefined,
        }
      )
    ).rejects.toThrow('interrupted')
    expect(seek).toHaveBeenCalledTimes(1)
    expect(seek).toHaveBeenLastCalledWith(900_000)
  } finally {
    editorStore.setState(() => previous)
    capture.mockRestore()
    pause.mockRestore()
    seek.mockRestore()
    previewCanvas.current = original
  }
})
