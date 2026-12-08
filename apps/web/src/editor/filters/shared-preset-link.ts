import {
  type DecodedSharedPreset,
  decodeSharedPreset,
  sharedPresetCode,
  uniquePresetName,
} from '@trimo/core'

export const presetFromLink = (
  link: string,
  taken: readonly { name: string }[]
): DecodedSharedPreset => {
  const code = sharedPresetCode(link)
  if (code === null) return { _tag: 'Invalid' }
  const decoded = decodeSharedPreset(code)
  if (decoded._tag !== 'Ok') return decoded
  return {
    _tag: 'Ok',
    preset: {
      ...decoded.preset,
      name: uniquePresetName(taken, decoded.preset.name),
    },
  }
}
