import { lastUsedAt, PROXY_BUDGET_BYTES, proxiesToEvict } from '@trimo/core'
import { anyProjectOpen } from '@/projects/project-lock'
import { PROXIES_DIR } from '@/projects/project-storage'
import {
  loadProjects,
  projectPath,
  projectsStore,
} from '@/projects/projects-store'
import { listFiles, readText, removeFile } from '@/storage/opfs'
import { mediaStore } from './media-store'

export const trimProxies = async (budget = PROXY_BUDGET_BYTES) => {
  const files = await Promise.all(
    (await listFiles(PROXIES_DIR))
      .filter((handle) => /^[^.]+\.mp4$/.test(handle.name))
      .map((handle) => handle.getFile())
  )
  if (files.reduce((total, file) => total + file.size, 0) <= budget) return
  await loadProjects()
  const projects = await Promise.all(
    projectsStore.state.projects.map(async (entry) => ({
      json: (await readText(projectPath(entry.id))) ?? '',
      usedAt: Math.max(entry.openedAt, entry.updatedAt),
    }))
  )
  const evicted = proxiesToEvict(
    files.map((file) => ({
      name: file.name,
      bytes: file.size,
      usedAt: lastUsedAt(assetIdOf(file.name), projects),
    })),
    budget
  ).filter((name) => !(assetIdOf(name) in mediaStore.state.proxies))
  if (await anyProjectOpen()) return
  await Promise.all(evicted.map((name) => removeFile(`${PROXIES_DIR}/${name}`)))
}

const assetIdOf = (name: string) => name.slice(0, -'.mp4'.length)
