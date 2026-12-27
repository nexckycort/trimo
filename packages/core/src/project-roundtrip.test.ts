import { expect, test } from 'bun:test'
import { setClipSpeed } from './clip-timing.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { trimClip, trimRangeUs } from './timeline.ts'

test('speed rounding cannot make a trimmed clip unreadable', () => {
  const project = projectWith(videoAsset('a', 149_600))
  const fast = setClipSpeed(project, 'clip-a', 1.5)
  expect(fast.clips[0]?.speed).toBe(1.49)
  const trimmed = trimClip(fast, 'clip-a', 'start', 1_000)
  expect(trimmed.clips[0]?.inUs).toBe(599)
  expect(decodeProject(encodeProject(trimmed))._tag).toBe('Ok')
})

test('a saved clip shorter than the trim minimum cannot shrink further', () => {
  const asset = videoAsset('a', 149_600)
  const project = projectWith(asset)
  const first = project.clips[0]
  if (!first) throw new Error('Missing imported clip')
  const clip = { ...first, speed: 1.5 }
  const saved = { ...project, clips: [clip] }
  expect(trimRangeUs(clip, asset, 'start').maxUs).toBe(0)
  expect(trimClip(saved, clip.id, 'start', 1_000)).toBe(saved)
  expect(trimClip(saved, clip.id, 'end', -1_000)).toBe(saved)
})

test('narrow images still produce a readable even canvas', () => {
  for (const width of [1, 3000]) {
    const project = projectWith({
      ...imageAsset('a'),
      width,
      height: 3000 / width,
    })
    expect(project.canvas.width).toBe(width === 1 ? 2 : 1920)
    expect(project.canvas.height).toBe(width === 1 ? 1920 : 2)
    expect(decodeProject(encodeProject(project))._tag).toBe('Ok')
  }
})
