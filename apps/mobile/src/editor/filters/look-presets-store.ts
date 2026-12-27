import {
  addLookPreset,
  readLookPresets,
  deleteLookPreset,
  encodeLookPresets,
  type LookPreset,
  renameLookPreset,
} from '@trimo/core'
import { Paths } from 'expo-file-system'
import { create } from 'zustand'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { rebaseDocumentUris } from '@/lib/document-uris'
import { lookPresetsFile } from '@/lib/library'
import { reportError } from '@/lib/nexo'

const savedPresets = () => {
  const file = lookPresetsFile()
  return file.exists
    ? readLookPresets(rebaseDocumentUris(file.textSync(), Paths.document.uri))
    : []
}

const initial = savedPresets()

export const useLookPresets = create<{ presets: LookPreset[] }>()(() => ({
  presets: initial ?? [],
}))

let writes = Promise.resolve(true)

const update = (change: (presets: LookPreset[]) => LookPreset[]) => {
  writes = writes
    .then(async () => {
      if (!initial) throw new Error('Unreadable look presets')
      const presets = change(useLookPresets.getState().presets)
      await lookPresetsFile().write(encodeLookPresets(presets))
      useLookPresets.setState({ presets })
      return true
    })
    .catch((error) => {
      reportError(error, { area: 'look-presets' })
      toast(strings.filters.saveFailed)
      return false
    })
  return writes
}

export const saveLookPreset = (preset: LookPreset) =>
  update((presets) => addLookPreset(presets, preset))

export const renamePreset = (id: string, name: string) =>
  update((presets) => renameLookPreset(presets, id, name))

export const deletePreset = (id: string) =>
  update((presets) => deleteLookPreset(presets, id))
