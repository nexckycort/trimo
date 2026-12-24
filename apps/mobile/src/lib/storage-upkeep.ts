import {
  isGalleryUri,
  lastUsedAt,
  PROXY_BUDGET_BYTES,
  proxiesToEvict,
} from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { forgetProxies } from '@/editor/proxy-store'
import { useBusy } from './busy'
import { filesIn, projectsDir, templatesDir } from './library'
import {
  confirmedOrphans,
  referenceOf,
  unreferencedFiles,
} from './orphan-files'
import { flushSave } from './save-queue'

type Visit = { active: boolean }

const swept = { done: false }

export const tidyStorage = async (visit: Visit) => {
  await flushSave()
  await evictProxies(visit)
  if (swept.done || !visit.active) return
  await sweepOrphans(visit)
}

const evictProxies = async (visit: Visit) => {
  const proxies = filesOf(new Directory(Paths.document, 'proxies'))
    .filter((file) => /^[^.]+\.mp4$/.test(file.name))
    .map((file) => ({ file, bytes: file.size }))
  if (proxies.reduce((sum, { bytes }) => sum + bytes, 0) <= PROXY_BUDGET_BYTES)
    return
  const files = filesIn(projectsDir())
  const projects = await Promise.all(
    files
      .filter((file) => file.name.endsWith('.json'))
      .map(async (file) => ({
        json: await file.text(),
        usedAt: Math.max(
          ...files
            .filter((own) => referenceOf(own.name) === referenceOf(file.name))
            .map((own) => own.modificationTime ?? 0)
        ),
      }))
  )
  if (!visit.active) return
  const evicted = new Set<string>(
    proxiesToEvict(
      proxies.map(({ file, bytes }) => ({
        name: file.name,
        bytes,
        usedAt: lastUsedAt(referenceOf(file.name), projects),
      }))
    )
  )
  forgetProxies(new Set([...evicted].map(referenceOf)))
  proxies
    .filter(({ file }) => evicted.has(file.name) && file.exists)
    .forEach(({ file }) => file.delete())
}

const sweepOrphans = async (visit: Visit) => {
  const candidates = new Map<string, File>(
    [
      new Directory(Paths.document, 'media'),
      new Directory(Paths.document, 'luts'),
      new Directory(Paths.document, 'proxies'),
      new Directory(Paths.cache, 'ImagePicker'),
      new Directory(Paths.cache, 'DocumentPicker'),
    ].flatMap((dir) =>
      filesOf(dir).map((file) => [`${dir.name}/${file.name}`, file] as const)
    )
  )
  const orphans = await unreferencedFiles(
    [...candidates.keys(), ...((await TrimoEngine.keptMedia?.()) ?? [])],
    [
      ...filesIn(projectsDir()).sort(
        (a, b) =>
          Number(b.name.endsWith('.json')) - Number(a.name.endsWith('.json'))
      ),
      ...filesIn(templatesDir()),
      ...filesIn(new Directory(Paths.document)).filter((file) =>
        file.name.endsWith('.json')
      ),
    ].map((file) => () => file.text())
  )
  if (!visit.active || swept.done || useBusy.getState().pending > 0) return
  swept.done = true
  const seen = new File(Paths.cache, 'orphan-files.txt')
  const confirmed = confirmedOrphans(
    orphans,
    seen.exists ? seen.textSync() : ''
  )
  confirmed
    .flatMap((name) => candidates.get(name) ?? [])
    .filter((file) => file.exists)
    .forEach((file) => file.delete())
  await TrimoEngine.releaseMedia?.(confirmed.filter(isGalleryUri))
  await seen.write(orphans.join('\n'))
}

const filesOf = (dir: Directory) => (dir.exists ? filesIn(dir) : [])
