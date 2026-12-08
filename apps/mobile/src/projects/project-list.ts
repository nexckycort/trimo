import { type ProjectSummary, projectEndUs } from '@trimo/core'

export type ProjectRow = ReturnType<typeof toProjectRow>

export const toProjectRow = (project: ProjectSummary) => {
  const clip = project.clips[0]
  return {
    id: project.id,
    name: project.name,
    clipCount: project.clips.length,
    durationUs: projectEndUs(project),
    updatedAt: project.updatedAt,
    coverUri: clip ? project.assets[clip.assetId]?.uri : undefined,
    coverTimeUs: clip?.inUs ?? 0,
  }
}
