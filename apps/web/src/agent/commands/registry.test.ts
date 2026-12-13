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
