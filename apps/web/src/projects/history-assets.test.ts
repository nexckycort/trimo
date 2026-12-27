import { expect, test } from 'bun:test'
import {
  type Asset,
  addAssets,
  createProject,
  removeAssets,
  orphanedAssets,
} from '@trimo/core'
import { encodeHistory, NO_SAVED_STEPS } from '@trimo/core/undo-history'
import { historyAssets } from './history-assets'

test('a removed bin original stays protected by undo or redo until its project is deleted', () => {
  const asset: Asset = {
    id: 'video-id',
    uri: 'media/video-id.mp4',
    width: 320,
    height: 180,
    durationUs: 1_000_000,
    kind: 'video',
  }
  const before = addAssets(createProject({ id: 'p', name: 'Video', now: 1 }), [
    asset,
  ])
  const present = removeAssets(before, [asset.id])
  const history = encodeHistory({
    history: { past: [before, before], present, future: [before] },
    savedSteps: NO_SAVED_STEPS,
  })
  expect(orphanedAssets([asset], [history])).toEqual([])
  expect(historyAssets(history, present)).toEqual([asset])
  expect(historyAssets(history, before)).toEqual([])
  expect(historyAssets(null, present)).toEqual([])
})
