import * as Sharing from 'expo-sharing'
import { Alert } from 'react-native'
import { strings } from '@/i18n/strings'
import { fileKind } from './export-files'
import type { OutputFile } from './output-file'

export const share = (file: OutputFile, dialogTitle: string) => {
  const kind = fileKind(file.type)
  return Sharing.shareAsync(file.uri, {
    mimeType: kind.mimeType,
    UTI: kind.UTI,
    dialogTitle,
  }).catch((error: unknown) =>
    Alert.alert(
      strings.export.shareFailed,
      error instanceof Error ? error.message : String(error)
    )
  )
}
