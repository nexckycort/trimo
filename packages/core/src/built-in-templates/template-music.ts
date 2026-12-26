import type { Asset, Project } from '../project.ts'
import type { Template } from '../template.ts'
import { clamp } from '../timeline.ts'
import { clipsDurationUs } from './nested-layers.ts'

export type Song = Pick<Asset, 'uri' | 'durationUs'>

const MUSIC_FADE_US = 1_000_000

export const songAsset = (id: string, song: Song): Asset => ({
  id,
  uri: song.uri,
  kind: 'audio',
  durationUs: song.durationUs,
  width: 0,
  height: 0,
})

export const templateSong = (template: Template) => {
  const music = template.project.audioClips[0]
  return music ? template.project.assets[music.assetId] : undefined
}

export const setTemplateMusic = (project: Project, asset: Asset): Project => {
  if (asset.kind === 'image') return project
  const outUs = Math.min(asset.durationUs, clipsDurationUs(project.clips))
  return {
    ...project,
    assets: { ...project.assets, [asset.id]: asset },
    audioClips: [
      {
        id: 'music',
        assetId: asset.id,
        startUs: 0,
        inUs: 0,
        outUs,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: Math.min(MUSIC_FADE_US, Math.floor(outUs / 2)),
        track: 0,
      },
    ],
  }
}

export const refitTemplateMusic = (project: Project): Project => {
  const music = project.audioClips[0]
  const asset = music && project.assets[music.assetId]
  return asset ? setTemplateMusic(project, asset) : project
}

export const musicStartRange = (project: Project) => {
  const music = project.audioClips[0]
  const asset = music && project.assets[music.assetId]
  if (!asset) return null
  const lengthUs = music.outUs - music.inUs
  return {
    asset,
    inUs: music.inUs,
    lengthUs,
    maxInUs: Math.max(0, asset.durationUs - lengthUs),
  }
}

export const setMusicStart = (project: Project, inUs: number): Project => {
  const range = musicStartRange(project)
  if (!range) return project
  const startUs = Math.round(clamp(inUs, 0, range.maxInUs))
  if (startUs === range.inUs) return project
  return {
    ...project,
    audioClips: project.audioClips.map((clip, index) =>
      index === 0
        ? { ...clip, inUs: startUs, outUs: startUs + range.lengthUs }
        : clip
    ),
  }
}

export const removeTemplateMusic = (project: Project): Project =>
  project.audioClips.length === 0 ? project : { ...project, audioClips: [] }
