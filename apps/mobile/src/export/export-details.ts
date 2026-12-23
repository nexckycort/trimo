import { layoutClips, type Project, projectEndUs } from '@trimo/core'
import { TrimoEngine } from 'trimo-engine'
import { containerOf } from './export-files'
import type { ExportJob } from './export-job'

const MAX_REPORTED = 40

export const exportDetails = async (job: ExportJob, reached: number) => ({
  container: containerOf(job.settings),
  resolution: job.settings.resolution,
  fps: job.settings.fps,
  codec: job.settings.codec,
  quality: job.settings.quality,
  loudness: job.settings.loudness,
  subtitles: job.settings.subtitles,
  sizeLimitBytes: job.settings.sizeLimitBytes,
  gif: job.settings.gif,
  durationUs: projectEndUs(job.project),
  reached,
  overlays: job.project.overlays.length,
  texts: job.project.texts.length,
  filters: job.project.filters?.length ?? 0,
  audioClips: job.project.audioClips.length,
  clipCount: job.project.clips.length,
  clips: clipSummaries(job.project),
  sources: await sourceFormats(job.project),
})

const clipSummaries = (project: Project) => {
  const uris = videoUris(project)
  return layoutClips(project.clips)
    .slice(-MAX_REPORTED)
    .map((clip) => {
      const asset = project.assets[clip.assetId]
      return [
        `${clip.startUs}-${clip.endUs}`,
        `${asset?.kind} ${asset?.width}x${asset?.height}`,
        `source ${asset ? uris.indexOf(asset.uri) : -1}`,
        `in ${clip.inUs}`,
        `speed ${clip.speed}`,
        clip.reversed ? 'reversed' : null,
        clip.stabilize ? 'stabilized' : null,
        clip.filter ? `filter ${clip.filter}` : null,
        clip.effect ? `effect ${clip.effect.kind}` : null,
        clip.transitionUs > 0
          ? `${clip.transition?.kind} ${clip.transitionUs}`
          : null,
      ]
        .filter((part) => part !== null)
        .join(', ')
    })
}

const videoUris = (project: Project) =>
  [
    ...new Set(
      [...project.clips, ...project.overlays].flatMap((item) => {
        const asset = project.assets[item.assetId]
        return asset?.kind === 'video' ? [asset.uri] : []
      })
    ),
  ].slice(0, MAX_REPORTED)

const sourceFormats = async (project: Project) =>
  TrimoEngine.sourceFormats?.(videoUris(project)).catch(() => null)
