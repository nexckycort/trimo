import { expect, test } from 'bun:test'
import { CURVES } from './curve-paths.ts'
import { previewMediaTargets, showUncropped } from './editor-preview.ts'
import { overlayOn, projectWith, videoAsset } from './fixtures.test-support.ts'
import { setMask } from './look.ts'
import { DEFAULT_MASK } from './mask.ts'
import { CLIP_FRAMING } from './project.ts'

test('preview targets use timeline positions and skip missing media', () => {
  const project = projectWith(
    videoAsset('a', 1_000_000),
    videoAsset('b', 2_000_000)
  )
  const targets = previewMediaTargets({
    ...project,
    overlays: [
      overlayOn('o', 'a', 500_000, 100_000),
      overlayOn('missing', 'c', 0, 1),
    ],
  })
  expect(targets.clips[1]).toMatchObject({
    id: 'clip-b',
    startUs: 1_000_000,
    endUs: 3_000_000,
    source: { width: 1920, height: 1080 },
  })
  expect(targets.overlays).toHaveLength(1)
  expect(targets.overlays[0]).toMatchObject({
    id: 'o',
    startUs: 500_000,
    endUs: 600_000,
    aspect: 1080 / 1920,
  })
})

test('uncropped preview hides only the selected mask and leaves the project intact', () => {
  const project = setMask(
    projectWith(videoAsset('a', 1_000_000), videoAsset('b', 2_000_000)),
    { kind: 'clip', id: 'clip-a' },
    DEFAULT_MASK
  )
  expect(showUncropped(project, null)).toBe(project)
  const preview = showUncropped(project, 'clip-a')
  expect(preview.clips[0]).toMatchObject(CLIP_FRAMING)
  expect(preview.clips[0]?.mask).toBeUndefined()
  expect(project.clips[0]?.mask).toBeDefined()
  expect(preview.clips[1]).toBe(project.clips[1])
})

test('easing paths span the plot and hold jumps at the right edge', () => {
  expect(CURVES.hold).toBe('M3 21L21 21L21 3')
  Object.values(CURVES).forEach((path) =>
    expect(path).toMatch(/^M3 21.*L21 3$/)
  )
})
