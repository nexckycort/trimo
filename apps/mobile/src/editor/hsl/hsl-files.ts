import { type Lut, readHslRecipe, STORED_LUT_SIZE } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'

const HEADER_BYTES = 512

export const readHslSource = async (uri: string) => {
  const handle = new File(uri).open()
  const bytes = await handle
    .readBytes(HEADER_BYTES)
    .finally(() => handle.close())
  return readHslRecipe(String.fromCharCode(...bytes))
}

export const writeHslLut = async (text: string, name: string): Promise<Lut> => {
  const dir = new Directory(Paths.document, 'luts')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const id = randomUUID()
  const file = new File(dir, `${id}.cube`)
  await file.write(text)
  return { id, uri: file.uri, name, size: STORED_LUT_SIZE }
}

export const deleteHslLut = (lut: Lut) => {
  const file = new File(lut.uri)
  if (file.exists) file.delete()
}
