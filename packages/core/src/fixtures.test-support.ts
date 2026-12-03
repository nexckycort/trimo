import { type Asset, createProject, type TextOverlay } from './project.ts'
import { insertClips } from './timeline.ts'

export const videoAsset = (id: string, durationUs: number): Asset => ({
  id,
  uri: `file:///media/${id}.mp4`,
  kind: 'video',
  durationUs,
  width: 1920,
  height: 1080,
})

export const imageAsset = (id: string): Asset => ({
  id,
  uri: `file:///media/${id}.jpg`,
  kind: 'image',
  durationUs: 0,
  width: 1080,
  height: 1920,
})

export const audioAsset = (id: string, durationUs: number): Asset => ({
  id,
  uri: `file:///media/${id}.m4a`,
  kind: 'audio',
  durationUs,
  width: 0,
  height: 0,
})

export const textOverlay = (
  id: string,
  startUs: number,
  endUs: number
): TextOverlay => ({
  id,
  text: id,
  startUs,
  endUs,
  x: 0.5,
  y: 0.5,
  size: 0.06,
  color: '#ffffff',
  background: false,
})

export const projectWith = (...assets: Asset[]) =>
  insertClips(
    createProject({ id: 'p1', name: 'Test', now: 0 }),
    assets.map((asset) => ({ clipId: `clip-${asset.id}`, asset })),
    0
  )
