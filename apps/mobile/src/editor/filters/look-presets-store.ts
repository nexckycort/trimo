import {
  addLookPreset,
  decodeLookPresets,
  deleteLookPreset,
  encodeLookPresets,
  type LookPreset,
  renameLookPreset,
} from '@trimo/core'
import { Paths } from 'expo-file-system'
import { create } from 'zustand'
import { rebaseDocumentUris } from '@/lib/document-uris'
import { lookPresetsFile } from '@/lib/library'

const savedPresets = () => {
  const file = lookPresetsFile()
  return file.exists
    ? decodeLookPresets(rebaseDocumentUris(file.textSync(), Paths.document.uri))
    : []
}

export const useLookPresets = create<{ presets: LookPreset[] }>()(() => ({
  presets: savedPresets(),
}))

const update = (change: (presets: LookPreset[]) => LookPreset[]) => {
  const presets = change(useLookPresets.getState().presets)
  useLookPresets.setState({ presets })
  void lookPresetsFile().write(encodeLookPresets(presets))
}

export const saveLookPreset = (preset: LookPreset) =>
  update((presets) => addLookPreset(presets, preset))

export const renamePreset = (id: string, name: string) =>
  update((presets) => renameLookPreset(presets, id, name))

export const deletePreset = (id: string) =>
  update((presets) => deleteLookPreset(presets, id))
