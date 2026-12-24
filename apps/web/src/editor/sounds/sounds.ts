import { type SoundEffect, type SoundEffectId, soundAsset } from '@trimo/core'
import { fileExists, requestPersistence, writeFile } from '@/storage/opfs'

const FILES = import.meta.glob<string>(
  '../../../../mobile/assets/sounds/*.m4a',
  { eager: true, query: '?url', import: 'default' }
)

export const soundUrl = (id: SoundEffectId) =>
  FILES[`../../../../mobile/assets/sounds/${id}.m4a`]!

export const soundMedia = async (sound: SoundEffect) => {
  const asset = soundAsset(sound, `media/sound-${sound.id}.m4a`)
  if (await fileExists(asset.uri)) return asset
  const response = await fetch(soundUrl(sound.id))
  if (!response.ok || !response.body)
    throw new Error(`Could not load a sound: ${response.status}`)
  void requestPersistence()
  await writeFile(asset.uri, response.body)
  return asset
}
