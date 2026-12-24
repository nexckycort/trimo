import { type Asset, createProject, insertClips, uniqueName } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { locale } from '@/i18n/strings'
import { saveProject } from '@/lib/project-storage'

export const saveNewProject = async (
  assets: readonly Asset[],
  takenNames: readonly string[]
) => {
  const now = Date.now()
  const project = insertClips(
    createProject({
      id: randomUUID(),
      name: uniqueName(new Date(now).toLocaleDateString(locale), takenNames),
      now,
    }),
    assets.map((asset) => ({ clipId: randomUUID(), asset })),
    0
  )
  await saveProject(project)
  return project.id
}
