import { contentTag, mapLimited, sampleRanges } from '@trimo/core'
import { CryptoDigestAlgorithm, digest } from 'expo-crypto'
import { File } from 'expo-file-system'

export const storedTag = async (uri: string) => {
  const file = new File(uri)
  if (!file.exists) return null
  const bytes = file.size
  const ranges = sampleRanges(bytes)
  const handle = file.open()
  const samples = await mapLimited(ranges, 1, (range) => {
    handle.offset = range.start
    return handle.readBytes(range.end - range.start)
  }).finally(() => handle.close())
  const joined = new Uint8Array(
    samples.reduce((total, sample) => total + sample.length, 0)
  )
  samples.reduce((offset, sample) => {
    joined.set(sample, offset)
    return offset + sample.length
  }, 0)
  return contentTag(bytes, await digest(CryptoDigestAlgorithm.SHA256, joined))
}
