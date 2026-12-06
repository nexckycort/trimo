import { MAX_CUTOUT_US, MAX_REVERSE_US } from '@trimo/core'

export type MediaRange = {
  assetId: string
  inUs: number
  outUs: number
}

export const planMedia = (
  range: MediaRange,
  kind: 'reverse' | 'video' | 'image'
) => {
  if (
    !range.assetId ||
    /[/\\]/.test(range.assetId) ||
    range.assetId.includes('\0')
  )
    throw new RangeError('Invalid source asset ID')
  if (
    !Number.isSafeInteger(range.inUs) ||
    !Number.isSafeInteger(range.outUs) ||
    range.inUs < 0 ||
    (kind === 'image'
      ? range.inUs !== 0 || range.outUs !== 0
      : range.inUs >= range.outUs)
  )
    throw new RangeError('Invalid media range')

  const durationUs = range.outUs - range.inUs
  if (kind === 'reverse' && durationUs > MAX_REVERSE_US)
    throw new RangeError('Reverse jobs can cover up to 30 seconds')
  if (kind === 'video' && durationUs > MAX_CUTOUT_US)
    throw new RangeError('Cutouts can cover up to 60 seconds')

  const key = `${range.assetId}-${range.inUs}-${range.outUs}`
  const id = kind === 'reverse' ? key : `matte-${key}`
  const name = `${id}.${kind === 'image' ? 'png' : 'mp4'}`
  return {
    id,
    name,
    uri: `media/${name}`,
    durationUs,
    kind: kind === 'image' ? ('image' as const) : ('video' as const),
  }
}
