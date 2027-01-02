import { type ProjectSummary, projectEndUs } from '@trimo/core'

export type ProjectRow = Omit<ReturnType<typeof toProjectRow>, 'canvas'> & {
  canvas?: ProjectSummary['canvas']
  unreadable?: string
  retryable?: boolean
}

export type ProjectActions = {
  open: (id: string) => void
  rename: (id: string, name: string) => void
  duplicate: (id: string, name: string) => void
  share: (id: string) => void
  sendToPc: (id: string) => void
  saveAsTemplate: (id: string) => void
  remove: (id: string) => void
}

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
    canvas: project.canvas,
  }
}

export const unreadableRow = (
  file: { name: string; modificationTime: number | null },
  message: string
): ProjectRow => ({
  id: file.name.slice(0, -5),
  name: file.name,
  updatedAt: file.modificationTime ?? 0,
  durationUs: 0,
  clipCount: 0,
  coverTimeUs: 0,
  coverUri: undefined,
  unreadable: message,
})
