import type { Asset } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { fileExists, writeFile } from '@/storage/opfs'

export const STICKERS = [
  {
    name: 'heart',
    label: strings.stickers.names.heart,
    width: 512,
    height: 512,
  },
  { name: 'star', label: strings.stickers.names.star, width: 512, height: 512 },
  {
    name: 'sparkles',
    label: strings.stickers.names.sparkles,
    width: 512,
    height: 512,
  },
  {
    name: 'arrow',
    label: strings.stickers.names.arrow,
    width: 512,
    height: 512,
  },
  {
    name: 'curved-arrow',
    label: strings.stickers.names.curvedArrow,
    width: 512,
    height: 512,
  },
  {
    name: 'circle',
    label: strings.stickers.names.circle,
    width: 512,
    height: 512,
  },
  {
    name: 'speech-bubble',
    label: strings.stickers.names.speechBubble,
    width: 512,
    height: 512,
  },
  { name: 'wow', label: strings.stickers.names.wow, width: 512, height: 512 },
  {
    name: 'subscribe',
    label: strings.stickers.names.subscribe,
    width: 640,
    height: 200,
  },
  { name: 'like', label: strings.stickers.names.like, width: 400, height: 200 },
] as const

export type Sticker = (typeof STICKERS)[number]

export const stickerUrl = (sticker: Sticker) => `/stickers/${sticker.name}.png`

export const stickerMedia = async (sticker: Sticker): Promise<Asset | null> => {
  const asset = stickerAsset(sticker)
  if (!(await fileExists(asset.uri))) {
    const response = await fetch(stickerUrl(sticker))
    if (!response.ok || !response.body) return null
    await writeFile(asset.uri, response.body)
  }
  return asset
}

export const stickerAsset = (sticker: Sticker): Asset => ({
  id: `sticker-${sticker.name}`,
  uri: `media/sticker-${sticker.name}.png`,
  kind: 'image',
  durationUs: 0,
  width: sticker.width,
  height: sticker.height,
})
