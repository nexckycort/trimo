import { type SoundEffect, soundAsset } from '@trimo/core'
import { Asset } from 'expo-asset'
import { Directory, File, Paths } from 'expo-file-system'
import { SOUND_FILES } from './sound-files'

export const importSound = async (sound: SoundEffect) => {
  const library = new Directory(Paths.document, 'media')
  if (!library.exists) library.create({ intermediates: true, idempotent: true })
  const target = new File(library, `sound-${sound.id}.m4a`)
  if (!target.exists) {
    const bundled = await Asset.fromModule(
      SOUND_FILES[sound.id]
    ).downloadAsync()
    if (!bundled.localUri) throw new Error('A bundled sound has no local file')
    await new File(bundled.localUri).copy(target)
  }
  return soundAsset(sound, target.uri)
}
