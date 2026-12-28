import { createStore } from '@tanstack/react-store'
import {
  readFontLibrary,
  encodeFontLibrary,
  type ImportedFont,
  mergeFonts,
  type Project,
} from '@trimo/core'
import { writeMediaReferences } from '@/storage/media-references'
import { readText } from '@/storage/opfs'

export const FONTS_DIR = 'fonts'
export const FONT_LIBRARY_PATH = `${FONTS_DIR}/library.json`

export const fontLibraryStore = createStore<readonly ImportedFont[]>([])

export const withFontLibrary = <T>(
  run: (fonts: readonly ImportedFont[]) => Promise<T>
) =>
  navigator.locks.request(FONT_LIBRARY_PATH, async () => {
    const content = await readText(FONT_LIBRARY_PATH)
    const fonts = content === null ? [] : readFontLibrary(content)
    if (!fonts) throw new Error('Unreadable font library')
    fontLibraryStore.setState(() => fonts)
    return run(fonts)
  })

export const saveFontLibrary = async (fonts: readonly ImportedFont[]) => {
  await writeMediaReferences(FONT_LIBRARY_PATH, encodeFontLibrary(fonts), fonts)
  fontLibraryStore.setState(() => fonts)
}

export const adoptFonts = (project: Project) =>
  withFontLibrary(async (fonts) => {
    const merged = mergeFonts(fonts, Object.values(project.fonts ?? {}))
    if (merged.length !== fonts.length) await saveFontLibrary(merged)
  })
