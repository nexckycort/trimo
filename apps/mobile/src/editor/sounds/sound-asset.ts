import { type SoundEffect, soundAsset } from '@trimo/core'
import { importBundled } from '@/lib/bundled-media'
import { SOUND_FILES } from './sound-files'

export const importSound = async (sound: SoundEffect) =>
  soundAsset(
    sound,
    await importBundled(SOUND_FILES[sound.id], `sound-${sound.id}.m4a`)
  )
