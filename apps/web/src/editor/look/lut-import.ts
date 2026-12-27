import { formatCube, type Lut, MAX_CUBE_BYTES, prepareLut } from '@trimo/core'
import { LUTS_DIR } from '@/projects/project-storage'
import { requestPersistence, writeText } from '@/storage/opfs'

export type PickedLut = { _tag: 'Picked'; lut: Lut } | { _tag: 'Invalid' }

export const LUT_ACCEPT = '.cube'

export const importLut = async (file: File): Promise<PickedLut> => {
  if (file.size > MAX_CUBE_BYTES) return { _tag: 'Invalid' }
  const parsed = prepareLut(await file.text(), file.name)
  if (!parsed) return { _tag: 'Invalid' }
  const id = crypto.randomUUID()
  const uri = `${LUTS_DIR}/${id}.cube`
  void requestPersistence()
  await writeText(uri, formatCube(parsed.lut))
  return {
    _tag: 'Picked',
    lut: {
      id,
      uri,
      name: parsed.name,
      size: parsed.lut.size,
    },
  }
}
