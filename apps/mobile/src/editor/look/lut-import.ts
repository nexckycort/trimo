import {
  formatCube,
  type Lut,
  MAX_CUBE_BYTES,
  parseCube,
  resampleCube,
  STORED_LUT_SIZE,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import { busyWhile } from '@/lib/busy'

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
  const parsed = parseCube(await new File(picked.uri).text())
  if (parsed._tag !== 'Ok') return { _tag: 'Invalid' }
  const lut = resampleCube(
    parsed.lut,
    Math.min(parsed.lut.size, STORED_LUT_SIZE)
  )
  const dir = new Directory(Paths.document, 'luts')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const id = randomUUID()
  const file = new File(dir, `${id}.cube`)
  await file.write(formatCube(lut))
  return {
    _tag: 'Picked',
    lut: {
      id,
      uri: file.uri,
      name: (parsed.lut.title ?? picked.name.replace(/\.cube$/i, '')).slice(
        0,
        40
      ),
      size: lut.size,
    },
  }
}
