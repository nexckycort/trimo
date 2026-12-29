import {
  isGalleryUri,
  lastUses,
  PROXY_BUDGET_BYTES,
  proxiesToEvict,
  readAhead,
} from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { forgetProxies } from '@/editor/proxy-store'
import { useBusy } from './busy'
import { projectsDir, templatesDir } from './library'
import {
  confirmedOrphans,
  referenceOf,
  unreferencedFiles,
} from './orphan-files'
import { flushSave } from './save-queue'
import { filesIn, type StoredFile, storedFilesIn } from './stored-files'
import { mapInSlices, timeSlices } from './time-slices'

type Visit = { active: boolean }

const swept = { done: false }

export const tidyStorage = async (visit: Visit) => {
  await flushSave()
  try {
    await evictProxies(visit)
    if (swept.done || !visit.active) return
    await sweepOrphans(visit)
  } catch (error) {
    if (
      error instanceof Error &&
      /FileSystemFile.text[\s\S]*ENOENT/.test(error.message)
    )
      return
    throw error
  }
}

const evictProxies = async (visit: Visit) => {
  const keepGoing = timeSlices(() => visit.active)
  const derived = await storedFilesIn(new Directory(Paths.document, 'proxies'))
  const proxies = await mapInSlices(
    derived.filter(({ name }) => /^[^.]+\.mp4$/.test(name)),
    ({ name, open }) => {
      const file = open()
      return { file, name, bytes: file.size }
    },
    keepGoing
  )
  if (!proxies) return
  if (proxies.reduce((sum, { bytes }) => sum + bytes, 0) <= PROXY_BUDGET_BYTES)
    return
  const files = await mapInSlices(
    await storedFilesIn(projectsDir()),
    ({ name, open }) => {
      const file = open()
      return { file, name, usedAt: file.modificationTime ?? 0 }
    },
    keepGoing
  )
  if (!files) return
  const usedAt = new Map<string, number>()
  files.forEach((own) => {
    const id = referenceOf(own.name)
    usedAt.set(id, Math.max(usedAt.get(id) ?? 0, own.usedAt))
  })
  const uses = await lastUses(
    proxies.map(({ name }) => referenceOf(name)),
    files
      .filter(({ name }) => name.endsWith('.json'))
      .map(({ file, name }) => ({
        read: () => file.text(),
        usedAt: usedAt.get(referenceOf(name)) ?? 0,
      })),
    keepGoing
  )
  if (!uses) return
  const evicted = new Set<string>(
    proxiesToEvict(
      proxies.map(({ name, bytes }) => ({
        name,
        bytes,
        usedAt: uses.get(referenceOf(name)) ?? 0,
      }))
    )
  )
  forgetProxies(new Set([...evicted].map(referenceOf)))
  proxies
    .filter(({ file, name }) => evicted.has(name) && file.exists)
    .forEach(({ file }) => file.delete())
}

const sweepOrphans = async (visit: Visit) => {
  const keepGoing = timeSlices(() => visit.active)
  const stored = await Promise.all(
    [
      new Directory(Paths.document, 'media'),
      new Directory(Paths.document, 'luts'),
      new Directory(Paths.document, 'proxies'),
      new Directory(Paths.cache, 'ImagePicker'),
      new Directory(Paths.cache, 'DocumentPicker'),
    ].map(async (dir) => ({ dir: dir.name, files: await storedFilesIn(dir) }))
  )
  const candidates = new Map<string, StoredFile>(
    stored.flatMap(({ dir, files }) =>
      files
        .filter((file) => dir !== 'proxies' || !file.name.endsWith('.tmp.mp4'))
        .map((file) => [`${dir}/${file.name}`, file] as const)
    )
  )
  const kept = (await TrimoEngine.keptMedia?.()) ?? []
  const [projects, templates] = await Promise.all([
    storedFilesIn(projectsDir()),
    storedFilesIn(templatesDir()),
  ])
  const orphans = await unreferencedFiles(
    [...candidates.keys(), ...kept],
    readAhead(
      [
        ...projects.filter(({ name }) => name.endsWith('.json')),
        ...projects.filter(({ name }) => !name.endsWith('.json')),
        ...templates,
      ]
        .map((file) => () => file.open().text())
        .concat(
          filesIn(new Directory(Paths.document))
            .filter((file) => file.name.endsWith('.json'))
            .map((file) => () => file.text())
        )
    ),
    keepGoing
  )
  if (!orphans || !visit.active) return
  if (swept.done || useBusy.getState().pending > 0) return
  swept.done = true
  const seen = new File(Paths.cache, 'orphan-files.txt')
  const confirmed = confirmedOrphans(
    orphans,
    seen.exists ? seen.textSync() : ''
  )
  confirmed
    .flatMap((name) => candidates.get(name)?.open() ?? [])
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
  await TrimoEngine.releaseMedia?.(confirmed.filter(isGalleryUri))
  await seen.write(orphans.join('\n'))
}
