import { describe, expect, test } from 'bun:test'
import {
  addImported,
  createProject,
  IMAGE_CLIP_US,
  type Asset,
} from './index.ts'

const makeAsset = (
  id: string,
  kind: Asset['kind'],
  durationUs: number,
  width = 1080,
  height = 1920
): Asset => ({ id, uri: `media/${id}`, kind, durationUs, width, height })
const ids = () => {
  let next = 0
  return () => `id-${++next}`
}

describe('addImported', () => {
  const project = createProject({ id: 'p', name: 'P', now: 0 })
  const clipAsset = makeAsset('v', 'video', 4_000_000)
  const photo = makeAsset('i', 'image', IMAGE_CLIP_US, 800, 600)
  const song = makeAsset('s', 'audio', 10_000_000, 0, 0)
  const voice = makeAsset('w', 'audio', 3_000_000, 0, 0)

  test('videos and photos join the end of the main track in order', () => {
    const first = addImported(project, [clipAsset], ids())
    const next = addImported(first, [photo, clipAsset], ids())
    expect(next.clips.map((clip) => [clip.assetId, clip.outUs])).toEqual([
      ['v', 4_000_000],
      ['i', IMAGE_CLIP_US],
      ['v', 4_000_000],
    ])
  })

  test('the first clip sets the canvas to its shape', () => {
    expect(addImported(project, [clipAsset], ids()).canvas).toMatchObject({
      width: 1080,
      height: 1920,
    })
  })

  test('audio files go on the audio track one after another', () => {
    const next = addImported(project, [song, clipAsset, voice], ids())
    expect(next.clips).toHaveLength(1)
    expect(next.audioClips.map((clip) => [clip.assetId, clip.startUs])).toEqual(
      [
        ['s', 0],
        ['w', 10_000_000],
      ]
    )
    expect(Object.keys(next.assets).sort()).toEqual(['s', 'v', 'w'])
  })

  test('nothing imported leaves the project untouched', () => {
    expect(addImported(project, [], ids())).toBe(project)
  })
})
