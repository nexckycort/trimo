import { Directory, File, Paths } from 'expo-file-system'

export const deleteReceivedCopy = (uri: string) => {
  const iosInbox = new Directory(Paths.document, 'Inbox').uri
  const pickerCache = Paths.cache.uri
  if (![iosInbox, pickerCache].some((dir) => uri.startsWith(dir))) return
  const file = new File(uri)
  if (file.exists) file.delete()
}
