import { type Chapter, decodeChapters, encodeChapters } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import { projectsDir } from './library'
import { reportError } from './nexo'

const fileFor = (projectId: string) =>
  new File(projectsDir(), `${projectId}.chapters`)

export const loadChapters = async (
  id: string
): Promise<{ chapters: readonly Chapter[]; damaged: boolean }> => {
  const file = fileFor(id)
  if (!file.exists) return { chapters: [], damaged: false }
  const chapters = decodeChapters(await file.text())
  if (chapters) return { chapters, damaged: false }

  await file.copy(new File(projectsDir(), `${id}.chapters.backup`), {
    overwrite: true,
  })
  reportError(new Error('Chapters file is damaged'), { area: 'chapters-load' })
  await saveChapters(id, [])
  return { chapters: [], damaged: true }
}

export const copyChapters = async (fromId: string, toId: string) => {
  const file = fileFor(fromId)
  if (file.exists) await file.copy(fileFor(toId))
}

export const saveChapters = async (
  projectId: string,
  chapters: readonly Chapter[]
) => {
  const temp = new File(projectsDir(), `${projectId}.chapters.tmp`)
  await temp.write(encodeChapters(chapters))
  await temp.move(fileFor(projectId), { overwrite: true })
}

export const shareChaptersFile = async (content: string, title: string) => {
  const { shareAsync } = await import('expo-sharing')
  const cache = new Directory(Paths.cache, 'chapter-exports')
  cache.create({ idempotent: true, intermediates: true })
  cache.list().forEach((entry) => {
    if (
      entry instanceof File &&
      entry.name.endsWith('.txt') &&
      entry.modificationTime !== null &&
      Date.now() - entry.modificationTime > 86_400_000
    )
      entry.delete()
  })
  const temp = new File(cache, `chapters-${randomUUID()}.txt`)
  await temp.write(content + '\n')
  await shareAsync(temp.uri, {
    mimeType: 'text/plain',
    UTI: 'public.plain-text',
    dialogTitle: title,
  })
}
