import { createStore, useSelector } from '@tanstack/react-store'
import {
  addLookPreset,
  readLookPresets,
  deleteLookPreset,
  encodeLookPresets,
  type LookPreset,
  renameLookPreset,
  uniquePresetName,
} from '@trimo/core'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { LOOK_PRESETS_PATH } from '@/projects/project-storage'
import { writeMediaReferences } from '@/storage/media-references'
import { readText, requestPersistence } from '@/storage/opfs'

const store = createStore<LookPreset[]>([])

const readPresets = async () => {
  const content = await readText(LOOK_PRESETS_PATH)
  const presets = content === null ? [] : readLookPresets(content)
  if (!presets) throw new Error('Unreadable look presets')
  return presets
}

let loaded: Promise<unknown> | undefined

export function useLookPresets() {
  useEffect(() => {
    loaded ??= navigator.locks
      .request(LOOK_PRESETS_PATH, async () => {
        const presets = await readPresets()
        store.setState(() => presets)
      })
      .catch(() => {
        loaded = undefined
        toast.error(strings.webProjects.saveFailed, { id: 'save-failed' })
      })
  }, [])
  return useSelector(store, (presets) => presets)
}

const update = (change: (presets: LookPreset[]) => LookPreset[]) =>
  navigator.locks
    .request(LOOK_PRESETS_PATH, async () => {
      const presets = await readPresets()
      const next = change(presets)
      void requestPersistence()
      await writeMediaReferences(
        LOOK_PRESETS_PATH,
        encodeLookPresets(next),
        next.flatMap((preset) => (preset.lut ? [preset.lut.lut] : []))
      )
      store.setState(() => next)
    })
    .then(
      () => true,
      () => {
        toast.error(strings.webProjects.saveFailed, { id: 'save-failed' })
        return false
      }
    )

export const saveLookPreset = (preset: LookPreset) =>
  update((presets) => addLookPreset(presets, preset))

export const importLookPreset = async (preset: LookPreset) => {
  const added = { name: preset.name }
  const saved = await update((presets) => {
    added.name = uniquePresetName(presets, preset.name)
    return addLookPreset(presets, { ...preset, name: added.name })
  })
  return saved ? added.name : null
}

export const renamePreset = (id: string, name: string) =>
  update((presets) => renameLookPreset(presets, id, name))

export const deletePreset = (id: string) =>
  update((presets) => deleteLookPreset(presets, id))
