import {
  readFontLibrary,
  encodeFontLibrary,
  type FontImport,
  type ImportedFont,
  MAX_FONT_BYTES,
  mergeFonts,
  planFontImport,
  type Project,
} from '@trimo/core'
import { CryptoDigestAlgorithm, digest } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import { loadAsync } from 'expo-font'
import { create } from 'zustand'
import { removeBrandFont } from '@/brand/brand-store'
import { busyWhile } from '@/lib/busy'
import { rebaseDocumentUris } from '@/lib/document-uris'
import {
  deleteUnreferencedMedia,
  fontLibraryFile,
  fontsDir,
} from '@/lib/library'
import { reportError } from '@/lib/nexo'
import { useEditor } from '../editor-store'

const savedFonts = () => {
  const file = fontLibraryFile()
  return file.exists
    ? readFontLibrary(rebaseDocumentUris(file.textSync(), Paths.document.uri))
    : []
}

const initial = savedFonts()

export const useMyFonts = create<{
  fonts: readonly ImportedFont[]
  loaded: readonly string[]
}>()(() => ({ fonts: initial ?? [], loaded: [] }))

const saveFonts = async (fonts: readonly ImportedFont[]) => {
  if (!initial) throw new Error('Unreadable font library')
  await fontLibraryFile().write(encodeFontLibrary(fonts))
  useMyFonts.setState({ fonts })
}

const loading = new Set<string>()

export const loadImportedFont = (id: string) => {
  if (loading.has(id)) return
  const font =
    useMyFonts.getState().fonts.find((mine) => mine.id === id) ??
    useEditor.getState().history.present.fonts?.[id]
  if (!font) return
  loading.add(id)
  loadAsync({ [id]: { uri: font.uri } }).then(
    () => useMyFonts.setState((state) => ({ loaded: [...state.loaded, id] })),
    (error: unknown) => {
      loading.delete(id)
      reportError(error, { area: 'font-load' })
    }
  )
}

export const importFont = () => busyWhile(pickFont)

const pickFont = async (): Promise<FontImport | null> => {
  if (!initial) return { _tag: 'Invalid' }
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
  })
  const picked = result.assets?.[0]
  if (!picked) return null
  const source = new File(picked.uri)
  if (!source.exists || /\.(png|jpe?g|gif|webp|heic)$/i.test(picked.name))
    return { _tag: 'Invalid' }
  if (source.size > MAX_FONT_BYTES) return { _tag: 'Invalid' }
  const bytes = await source.bytes()
  const fonts = useMyFonts.getState().fonts
  const plan = planFontImport(
    fonts,
    { bytes, hash: await sha256(bytes), fileName: picked.name },
    (fileName) => new File(fontsDir(), fileName).uri
  )
  if (plan._tag !== 'New') return plan
  const target = new File(plan.font.uri)
  if (!target.exists) await source.move(target)
  if (!(await canDraw(plan.font))) {
    target.delete()
    return { _tag: 'Invalid' }
  }
  await saveFonts([plan.font, ...fonts])
  return plan
}

const canDraw = (font: ImportedFont) =>
  loadAsync({ [font.id]: { uri: font.uri } }).then(
    () => true,
    () => false
  )

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(
    new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes)),
    (byte) => byte.toString(16).padStart(2, '0')
  ).join('')

export const removeFont = async (id: string) => {
  const fonts = useMyFonts.getState().fonts
  const font = fonts.find((mine) => mine.id === id)
  if (!font) return
  await saveFonts(fonts.filter((mine) => mine.id !== id))
  removeBrandFont(id)
  if (useEditor.getState().history.present.fonts?.[id]) return
  await deleteUnreferencedMedia([font])
}

export const adoptFonts = (project: Project) => {
  const fonts = useMyFonts.getState().fonts
  const merged = mergeFonts(fonts, Object.values(project.fonts ?? {}))
  return merged.length === fonts.length ? undefined : saveFonts(merged)
}
