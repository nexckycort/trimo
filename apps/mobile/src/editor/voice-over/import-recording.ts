import { type Asset, MIN_CLIP_US } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { File } from 'expo-file-system'
import { TrimoEngine } from 'trimo-engine'
import { copyIntoLibrary } from '@/lib/media-import'

export const importRecording = async (
  recordingUri: string
): Promise<Asset | null> => {
  const id = randomUUID()
  const uri = await copyIntoLibrary(recordingUri, id)
  new File(recordingUri).delete()
  const durationUs = Math.round(
    await TrimoEngine.probeAudio(uri).catch(() => 0)
  )
  if (durationUs < MIN_CLIP_US) {
    new File(uri).delete()
    return null
  }
  return { id, uri, kind: 'audio', durationUs, width: 0, height: 0 }
}
