import type { ExportPreference } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { useState } from 'react'
import {
  decodeExportPreference,
  encodeExportPreference,
  NO_PREFERENCE,
} from './export-preference'

export const useExportPreference = () => {
  const [preference, setPreference] = useState(savedPreference)
  const prefer = (patch: ExportPreference) => {
    const next = { ...preference, ...patch }
    setPreference(next)
    void preferenceFile().write(encodeExportPreference(next))
  }
  return [preference, prefer] as const
}

const preferenceFile = () => new File(Paths.document, 'export-settings.json')

const savedPreference = () => {
  const file = preferenceFile()
  return file.exists ? decodeExportPreference(file.textSync()) : NO_PREFERENCE
}
