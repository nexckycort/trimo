import {
  addProjectFont,
  FONT_CATALOG,
  type FontCategory,
  type ImportedFont,
  isImportedFont,
  mergeFonts,
  type Project,
  SYSTEM_FONT,
  usedFonts,
} from '@trimo/core'
import { useEffect } from 'react'
import { StyleSheet } from 'react-native'
import { strings } from '@/i18n/strings'
import { useToolState } from '../tools/tool-context'
import { loadImportedFont, useMyFonts } from './my-fonts-store'

export type TextFont = {
  id: string
  label: string
  category: FontCategory | 'mine'
}

export const TEXT_FONTS: readonly TextFont[] = FONT_CATALOG.map((font) =>
  font.id === SYSTEM_FONT
    ? { ...font, label: strings.textStyle.systemFont }
    : font
)

const systemFont = StyleSheet.create({ face: { fontWeight: '700' } }).face

const bundledFonts = StyleSheet.create(
  Object.fromEntries(
    TEXT_FONTS.filter((font) => font.id !== SYSTEM_FONT).map((font) => [
      font.id,
      { fontFamily: font.id },
    ])
  )
)

export const fontFace = (id: string) => bundledFonts[id] ?? systemFont

export const useFontFace = (id: string) => {
  const loaded = useMyFonts((state) => state.loaded.includes(id))
  useEffect(() => {
    if (isImportedFont(id)) loadImportedFont(id)
  }, [id])
  return loaded ? { fontFamily: id } : fontFace(id)
}

const toTextFont = (font: ImportedFont): TextFont => ({
  id: font.id,
  label: font.name,
  category: 'mine',
})

export const useMyTextFonts = (): readonly TextFont[] =>
  useMyFonts((state) => state.fonts).map(toTextFont)

export const useTextFonts = (): readonly TextFont[] => {
  const mine = useMyFonts((state) => state.fonts)
  const used = useToolState((state) => usedFonts(state.project))
  return [...mergeFonts(mine, used).map(toTextFont), ...TEXT_FONTS]
}

export const withFont = (project: Project, id: string) => {
  const font = useMyFonts.getState().fonts.find((mine) => mine.id === id)
  return font ? addProjectFont(project, font) : project
}
