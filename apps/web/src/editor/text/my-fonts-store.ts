import { useSelector } from '@tanstack/react-store'
import {
  addProjectFont,
  type FontImport,
  type ImportedFont,
  MAX_FONT_BYTES,
  mergeFonts,
  planFontImport,
  type Project,
  forgetBrandFont,
  usedFonts,
} from '@trimo/core'
import { useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import {
  fontLibraryStore,
  FONTS_DIR,
  saveFontLibrary,
  withFontLibrary,
} from '@/projects/font-library-storage'
import { deleteUnreferencedMedia } from '@/projects/project-storage'
import { readFile, requestPersistence, writeFile } from '@/storage/opfs'
import { updateBrandLibrary } from '../brand/brand-store'
import { editorStore } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import { TEXT_FONTS, type TextFont } from './fonts'

const faces = new Set<string>()

let loaded: Promise<boolean> | undefined

export const loadMyFonts = () => {
  loaded ??= withFontLibrary(async () => true).catch((error: unknown) => {
    loaded = undefined
    reportError(error, { area: 'font-load' })
    toast.error(strings.fonts.readFailed)
    return false
  })
  return loaded
}

export const useMyFonts = () => {
  useEffect(() => {
    void loadMyFonts()
  }, [])
  return useSelector(fontLibraryStore, (fonts) => fonts)
}

const registerFace = (font: ImportedFont) => {
  if (faces.has(font.id)) return
  faces.add(font.id)
  void readFile(font.uri)
    .then(async (file) => {
      if (!file) return faces.delete(font.id)
      const face = new FontFace(font.id, await file.arrayBuffer())
      document.fonts.add(await face.load())
      return true
    })
    .catch(() => faces.delete(font.id))
}

export const useTextFonts = (): readonly TextFont[] => {
  const mine = useMyFonts()
  const texts = useToolState((state) => state.project.texts)
  const projectFonts = useToolState((state) => state.project.fonts)
  const imported = useMemo(
    () =>
      mergeFonts(
        mine,
        usedFonts({ texts, ...(projectFonts && { fonts: projectFonts }) })
      ),
    [mine, texts, projectFonts]
  )
  useEffect(() => {
    imported.forEach(registerFace)
  }, [imported])
  return useMemo(
    () => [
      ...imported.map((font) => ({
        id: font.id,
        label: font.name,
        category: 'mine' as const,
      })),
      ...TEXT_FONTS,
    ],
    [imported]
  )
}

export const withFont = (project: Project, id: string) => {
  const font = fontLibraryStore.state.find((mine) => mine.id === id)
  return font ? addProjectFont(project, font) : project
}

export const importFont = async (file: File): Promise<FontImport> => {
  if (file.size > MAX_FONT_BYTES) return { _tag: 'Invalid' }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    (byte) => byte.toString(16).padStart(2, '0')
  ).join('')
  return withFontLibrary<FontImport>(async (fonts) => {
    const plan = planFontImport(
      fonts,
      { bytes, hash, fileName: file.name },
      (fileName) => `${FONTS_DIR}/${fileName}`
    )
    if (plan._tag !== 'New') return plan
    const face = await new FontFace(plan.font.id, bytes)
      .load()
      .catch(() => null)
    if (!face) return { _tag: 'Invalid' }
    void requestPersistence()
    await writeFile(plan.font.uri, file)
    await saveFontLibrary([plan.font, ...fonts])
    document.fonts.add(face)
    faces.add(plan.font.id)
    return plan
  })
}

export const removeFont = async (id: string) => {
  const font = await withFontLibrary(async (fonts) => {
    const found = fonts.find((mine) => mine.id === id)
    if (found) await saveFontLibrary(fonts.filter((mine) => mine.id !== id))
    return found
  })
  if (!font) return
  await updateBrandLibrary((library) => forgetBrandFont(library, id))
  if (editorStore.state.history.present.fonts?.[id]) return
  await deleteUnreferencedMedia([font])
}
