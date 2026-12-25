import { createStore, useSelector } from '@tanstack/react-store'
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
import { useEffect } from 'react'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import {
  moveFile,
  readText,
  requestPersistence,
  writeText,
} from '@/storage/opfs'

const PATH = 'text-templates.json'

const store = createStore<DecodedTextTemplateLibrary | { _tag: 'Loading' }>({
  _tag: 'Loading',
})

const withLibrary = <T>(
  run: (file: DecodedTextTemplateLibrary) => Promise<T>
) =>
  navigator.locks.request(PATH, async () => {
    const json = await readText(PATH)
    const file: DecodedTextTemplateLibrary =
      json === null
        ? { _tag: 'Ok', library: EMPTY_TEXT_TEMPLATE_LIBRARY }
        : decodeTextTemplateLibrary(json)
    store.setState(() => file)
    return run(file)
  })

const reportFailure = (error: unknown) => {
  reportError(error, { area: 'text-templates' })
  toast.error(strings.textTemplates.saveFailed)
  return false
}

let loaded: Promise<unknown> | undefined

export const useTextTemplateLibrary = () => {
  useEffect(() => {
    loaded ??= withLibrary(async () => {}).catch((error: unknown) => {
      loaded = undefined
      reportFailure(error)
    })
  }, [])
  return useSelector(store, (file) => file)
}

const update = (
  change: (library: TextTemplateLibrary) => TextTemplateLibrary
) =>
  withLibrary(async (file) => {
    if (file._tag !== 'Ok') return false
    const library = change(file.library)
    void requestPersistence()
    await writeText(PATH, encodeTextTemplateLibrary(library))
    store.setState(() => ({ _tag: 'Ok', library }))
    return true
  }).catch(reportFailure)

export const toggleFavorite = (templateId: string) =>
  update((library) => toggleFavoriteTextTemplate(library, templateId))

export const saveTemplate = (template: SavedTextTemplate) =>
  update((library) => saveTextTemplate(library, template))

export const renameTemplate = (id: string, name: string) =>
  update((library) => renameTextTemplate(library, id, name))

export const deleteTemplate = (id: string) =>
  update((library) => deleteTextTemplate(library, id))

export const startOver = () =>
  withLibrary(async (file) => {
    if (file._tag !== 'Corrupt') return
    await moveFile(PATH, `text-templates-${Date.now()}.damaged`)
    store.setState(() => ({
      _tag: 'Ok',
      library: EMPTY_TEXT_TEMPLATE_LIBRARY,
    }))
  }).catch(reportFailure)
