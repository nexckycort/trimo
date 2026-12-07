import {
  addAudioClip,
  addText,
  type Asset,
  createProject,
  insertClips,
} from '@trimo/core'
import { buildScene } from './scene'

export const video = (id: string, durationUs: number): Asset => ({
  id,
  uri: `opfs://${id}.mp4`,
  kind: 'video',
  durationUs,
  width: 1920,
  height: 1080,
})

export const LABELS = {
  mono: 'B&W',
  sepia: 'Sepia',
  vivid: 'Vivid',
  warm: 'Warm',
  cool: 'Cool',
  fade: 'Fade',
  goldenNight: 'Golden night',
  highSaturation: 'High saturation',
  tealOrange: 'Teal & orange',
  lasVegas: 'Las Vegas',
  orangeGreen: 'Orange & green',
  goodNight: 'Good night',
}

export const threeClips = () => {
  const project = insertClips(
    createProject({ id: 'p', name: 'p', now: 0 }),
    [
      { clipId: 'a', asset: video('a', 2_000_000) },
      { clipId: 'b', asset: video('b', 4_000_000) },
      { clipId: 'c', asset: video('c', 2_000_000) },
    ],
    0
  )
  return addText(
    addAudioClip(
      project,
      { ...video('music', 6_000_000), kind: 'audio', width: 0, height: 0 },
      'music',
      1_000_000
    ),
    'title',
    3_000_000,
    'Hi'
  )
}

export const sceneOf = (project = threeClips()) => buildScene(project, LABELS)

export const VIEW = { startUs: 0, pxPerSecond: 100, width: 1000 }
