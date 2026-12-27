import { existingFile } from '../derived/job.ts'
import { removeIfPresent } from '../derived/remove.ts'
import { PEAKS_PER_SECOND } from './protocol.ts'

type Source = Pick<File, 'size' | 'lastModified'>

const SOURCE_OFFSET = 8
const PEAKS_OFFSET = 24

export const peaksFileName = (assetId: string) => `${assetId}.v1.peaks`

export const cachedPeaks = async (
  assetId: string,
  source: Source,
  measure: () => Promise<Float32Array | null>,
  stillWanted: () => boolean
) => {
  const saved = await load(assetId, source).catch(() => null)
  if (saved) return saved
  const peaks = await measure()
  if (peaks && stillWanted())
    void save(assetId, encodePeaks(peaks, source)).catch(() => null)
  return peaks
}

const load = async (assetId: string, source: Source) => {
  const file = await existingFile(
    await peaksDirectory(),
    peaksFileName(assetId)
  )
  return file ? decodePeaks(await file.arrayBuffer(), source) : null
}

const save = async (assetId: string, bytes: ArrayBuffer) => {
  const directory = await peaksDirectory()
  const name = peaksFileName(assetId)
  const handle = await directory.getFileHandle(name, { create: true })
  try {
    const writable = await handle.createWritable()
    await writable.write(bytes)
    await writable.close()
  } catch (error) {
    await removeIfPresent(directory, name)
    throw error
  }
}

export const encodePeaks = (peaks: Float32Array, source: Source) => {
  const bytes = new ArrayBuffer(PEAKS_OFFSET + peaks.byteLength)
  new Float64Array(bytes, SOURCE_OFFSET, 2).set([
    source.size,
    source.lastModified,
  ])
  new Float32Array(bytes, PEAKS_OFFSET).set(peaks)
  const words = new Uint32Array(bytes)
  words[1] = PEAKS_PER_SECOND
  words[0] = checksum(words)
  return bytes
}

const decodePeaks = (bytes: ArrayBuffer, source: Source) => {
  if (bytes.byteLength < PEAKS_OFFSET || bytes.byteLength % 4 !== 0) return null
  const words = new Uint32Array(bytes)
  const saved = new Float64Array(bytes, SOURCE_OFFSET, 2)
  if (
    words[1] !== PEAKS_PER_SECOND ||
    saved[0] !== source.size ||
    saved[1] !== source.lastModified ||
    words[0] !== checksum(words)
  )
    return null
  return new Float32Array(bytes, PEAKS_OFFSET)
}

const checksum = (words: Uint32Array) =>
  words
    .subarray(1)
    .reduce((sum, word) => Math.imul(sum ^ word, 0x01000193), 0x811c9dc5) >>> 0

const peaksDirectory = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle('proxies', {
    create: true,
  })
