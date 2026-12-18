import { type Chapter, decodeChapters, encodeChapters } from '@trimo/core'
import { reportError } from '@/nexo/nexo'
import { PROJECTS_DIR } from '@/projects/projects-index'
import { readFile, readText, writeFile, writeText } from '@/storage/opfs'

const chapterPath = (id: string) => `${PROJECTS_DIR}/${id}.chapters`

export const loadChapters = async (
  id: string
): Promise<{ chapters: readonly Chapter[]; damaged: boolean }> => {
  const text = await readText(chapterPath(id))
  if (text === null) return { chapters: [], damaged: false }
  const chapters = decodeChapters(text)
  if (chapters) return { chapters, damaged: false }

  await writeText(`${chapterPath(id)}.backup`, text)
  reportError(new Error('Chapters file is damaged'), { area: 'chapters-load' })
  await saveChapters(id, [])
  return { chapters: [], damaged: true }
}

export const saveChapters = (id: string, chapters: readonly Chapter[]) =>
  writeText(chapterPath(id), encodeChapters(chapters))

export const copyChapters = async (fromId: string, toId: string) => {
  const file = await readFile(chapterPath(fromId))
  if (file) await writeFile(chapterPath(toId), file)
}
