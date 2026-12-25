import { Asset } from 'expo-asset'
import { Directory, File, Paths } from 'expo-file-system'

export const importBundled = async (source: number, name: string) => {
  const library = new Directory(Paths.document, 'media')
  if (!library.exists) library.create({ intermediates: true, idempotent: true })
  const target = new File(library, name)
  if (!target.exists) {
    const bundled = await Asset.fromModule(source).downloadAsync()
    if (!bundled.localUri) throw new Error(`${name} has no local file`)
    await new File(bundled.localUri).copy(target)
  }
  return target.uri
}
