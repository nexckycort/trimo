import { Asset } from 'expo-asset'
import { File } from 'expo-file-system'
import { mediaDir } from '@/lib/library'

export const importBundled = async (source: number, name: string) => {
  const library = mediaDir()
  const target = new File(library, name)
  if (!target.exists) {
    const bundled = await Asset.fromModule(source).downloadAsync()
    if (!bundled.localUri) throw new Error(`${name} has no local file`)
    await new File(bundled.localUri).copy(target)
  }
  return target.uri
}
