import {
  decodeTextTemplateLibrary,
  type DecodedTextTemplateLibrary,
  deleteTextTemplate,
  EMPTY_TEXT_TEMPLATE_LIBRARY,
  encodeTextTemplateLibrary,
  renameTextTemplate,
  type SavedTextTemplate,
  saveTextTemplate,
  type TextTemplateLibrary,
  toggleFavoriteTextTemplate,
} from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { create } from 'zustand'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { textTemplatesFile } from '@/lib/library'
import { reportError } from '@/lib/nexo'

const savedLibrary = (): DecodedTextTemplateLibrary => {
  const file = textTemplatesFile()
  return file.exists
    ? decodeTextTemplateLibrary(file.textSync())
    : { _tag: 'Ok', library: EMPTY_TEXT_TEMPLATE_LIBRARY }
}

const useStore = create<{ file: DecodedTextTemplateLibrary }>()(() => ({
  file: savedLibrary(),
}))

export const useTextTemplateLibrary = () => useStore((state) => state.file)

const queue = { written: Promise.resolve() }

const enqueue = (write: () => Promise<unknown>) => {
  queue.written = queue.written.then(write).then(
    () => undefined,
    (error: unknown) => {
      reportError(error, { area: 'text-templates-save' })
      toast(strings.textTemplates.saveFailed)
    }
  )
}

const write = async (library: TextTemplateLibrary) => {
  const temp = new File(Paths.document, 'text-templates.tmp')
  await temp.write(encodeTextTemplateLibrary(library))
  await temp.move(textTemplatesFile(), { overwrite: true })
}

const update = (
  change: (library: TextTemplateLibrary) => TextTemplateLibrary
) => {
  const file = useStore.getState().file
  if (file._tag !== 'Ok') return
  const library = change(file.library)
  useStore.setState({ file: { _tag: 'Ok', library } })
  enqueue(() => write(library))
}

export const toggleFavorite = (templateId: string) =>
  update((library) => toggleFavoriteTextTemplate(library, templateId))

export const saveTemplate = (template: SavedTextTemplate) =>
  update((library) => saveTextTemplate(library, template))

export const renameTemplate = (id: string, name: string) =>
  update((library) => renameTextTemplate(library, id, name))

export const deleteTemplate = (id: string) =>
  update((library) => deleteTextTemplate(library, id))

export const startOver = () =>
  enqueue(async () => {
    if (useStore.getState().file._tag !== 'Corrupt') return
    await textTemplatesFile().move(
      new File(Paths.document, `text-templates-${Date.now()}.damaged`)
    )
    useStore.setState({
      file: { _tag: 'Ok', library: EMPTY_TEXT_TEMPLATE_LIBRARY },
    })
  })
