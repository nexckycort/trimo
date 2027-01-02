import { File, Paths } from 'expo-file-system'
import type { ExportFileType, TextFile } from './export-files'

export type OutputFile = { uri: string; type: ExportFileType }

export const writeText = async (file: TextFile): Promise<OutputFile> => {
  const target = new File(Paths.cache, file.name)
  await target.write(file.text)
  return { uri: target.uri, type: file.type }
}
