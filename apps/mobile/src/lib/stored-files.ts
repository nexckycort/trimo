import { type Directory, File } from 'expo-file-system'
import { isPlainFileName } from './orphan-files'

export type StoredFile = { name: string; open: () => File }

export const filesIn = (dir: Directory) =>
  dir.list().filter((entry): entry is File => entry instanceof File)

export const storedFilesIn = async (
  dir: Directory
): Promise<readonly StoredFile[]> => {
  if (!dir.exists) return []
  const { readDirectoryAsync } = await import('expo-file-system/legacy')
  const names = await readDirectoryAsync(dir.uri)
  if (names.every(isPlainFileName))
    return names.map((name) => ({ name, open: () => new File(dir, name) }))
  return filesIn(dir).map((file) => ({ name: file.name, open: () => file }))
}
