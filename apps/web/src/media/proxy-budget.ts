import { lastUses, PROXY_BUDGET_BYTES, proxiesToEvict } from '@trimo/core'
import { anyProjectOpen } from '@/projects/project-lock'
import { PROXIES_DIR } from '@/projects/project-storage'
import {
  loadProjects,
  projectPath,
  projectsStore,
} from '@/projects/projects-store'
import { listFiles, readText, removeFile } from '@/storage/opfs'
import { timeSlices } from '@/storage/time-slices'
import { mediaStore } from './media-store'

export const trimProxies = async (budget = PROXY_BUDGET_BYTES) => {
  const files = await Promise.all(
    (await listFiles(PROXIES_DIR))
      .filter((handle) => /^[^.]+\.mp4$/.test(handle.name))
      .map((handle) => handle.getFile())
  )
  if (files.reduce((total, file) => total + file.size, 0) <= budget) return
  await loadProjects()
  const uses = await lastUses(
    files.map((file) => assetIdOf(file.name)),
    projectsStore.state.projects.map((entry) => ({
      read: async () => (await readText(projectPath(entry.id))) ?? '',
      usedAt: Math.max(entry.openedAt, entry.updatedAt),
    })),
    timeSlices()
  )
  if (!uses) return
  const evicted = proxiesToEvict(
    files.map((file) => ({
      name: file.name,
      bytes: file.size,
      usedAt: uses.get(assetIdOf(file.name)) ?? 0,
    })),
    budget
  ).filter((name) => !(assetIdOf(name) in mediaStore.state.proxies))
  if (await anyProjectOpen()) return
  await Promise.all(evicted.map((name) => removeFile(`${PROXIES_DIR}/${name}`)))
}

const assetIdOf = (name: string) => name.slice(0, -'.mp4'.length)
