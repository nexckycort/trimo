import {
  formatCube,
  type Lut,
  MAX_CUBE_BYTES,
  parseCube,
  resampleCube,
  STORED_LUT_SIZE,
} from '@trimo/core'
import { LUTS_DIR } from '@/projects/project-storage'
import { requestPersistence, writeText } from '@/storage/opfs'

export type PickedLut = { _tag: 'Picked'; lut: Lut } | { _tag: 'Invalid' }

export const LUT_ACCEPT = '.cube'

export const importLut = async (file: File): Promise<PickedLut> => {
  if (file.size > MAX_CUBE_BYTES) return { _tag: 'Invalid' }
  const parsed = parseCube(await file.text())
  if (parsed._tag !== 'Ok') return { _tag: 'Invalid' }
  const lut = resampleCube(
    parsed.lut,
    Math.min(parsed.lut.size, STORED_LUT_SIZE)
  )
  const id = crypto.randomUUID()
  const uri = `${LUTS_DIR}/${id}.cube`
  void requestPersistence()
  await writeText(uri, formatCube(lut))
  return {
    _tag: 'Picked',
    lut: {
      id,
      uri,
      name: (parsed.lut.title ?? file.name.replace(/\.cube$/i, '')).slice(
        0,
        40
      ),
      size: lut.size,
    },
  }
}
