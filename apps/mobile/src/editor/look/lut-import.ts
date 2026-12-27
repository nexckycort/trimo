import { formatCube, type Lut, MAX_CUBE_BYTES, prepareLut } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import { busyWhile } from '@/lib/busy'
import { lutsDir } from '@/lib/library'

export type PickedLut =
  | { _tag: 'Picked'; lut: Lut }
  | { _tag: 'Invalid' }
  | { _tag: 'Cancelled' }

export const pickLut = () => busyWhile(launchLutPicker)

const launchLutPicker = async (): Promise<PickedLut> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
  })
  const picked = result.assets?.[0]
  if (!picked) return { _tag: 'Cancelled' }
  if ((picked.size ?? 0) > MAX_CUBE_BYTES) return { _tag: 'Invalid' }
  const prepared = prepareLut(await new File(picked.uri).text(), picked.name)
  if (!prepared) return { _tag: 'Invalid' }
  const dir = lutsDir()
  const id = randomUUID()
  const file = new File(dir, `${id}.cube`)
  await file.write(formatCube(prepared.lut))
  return {
    _tag: 'Picked',
    lut: {
      id,
      uri: file.uri,
      name: prepared.name,
      size: prepared.lut.size,
    },
  }
}
