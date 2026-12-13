import { type Project, usersOfMedia } from '@trimo/core'

export const missingMediaUsers = (
  project: Project,
  missing: Readonly<Record<string, true>>
) =>
  usersOfMedia(
    project,
    Object.keys(missing).flatMap((id) => project.assets[id]?.uri ?? [])
  )
