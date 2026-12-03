import { Asset } from 'expo-asset'
import { Directory, File, Paths } from 'expo-file-system'
import { strings } from '@/i18n/strings'

export const STICKERS = [
  {
    name: 'heart',
    label: strings.stickers.names.heart,
    source: require('../../../assets/stickers/heart.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'star',
    label: strings.stickers.names.star,
    source: require('../../../assets/stickers/star.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'sparkles',
    label: strings.stickers.names.sparkles,
    source: require('../../../assets/stickers/sparkles.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'arrow',
    label: strings.stickers.names.arrow,
    source: require('../../../assets/stickers/arrow.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'curved-arrow',
    label: strings.stickers.names.curvedArrow,
    source: require('../../../assets/stickers/curved-arrow.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'circle',
    label: strings.stickers.names.circle,
    source: require('../../../assets/stickers/circle.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'speech-bubble',
    label: strings.stickers.names.speechBubble,
    source: require('../../../assets/stickers/speech-bubble.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'wow',
    label: strings.stickers.names.wow,
    source: require('../../../assets/stickers/wow.png'),
    width: 512,
    height: 512,
  },
  {
    name: 'subscribe',
    label: strings.stickers.names.subscribe,
    source: require('../../../assets/stickers/subscribe.png'),
    width: 640,
    height: 200,
  },
  {
    name: 'like',
    label: strings.stickers.names.like,
    source: require('../../../assets/stickers/like.png'),
    width: 400,
    height: 200,
  },
] as const

export type Sticker = (typeof STICKERS)[number]

export const stickerMedia = async (sticker: Sticker) => {
  const id = `sticker-${sticker.name}`
  const dir = new Directory(Paths.document, 'media')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const target = new File(dir, `${id}.png`)
  if (!target.exists) {
    const bundled = await Asset.fromModule(sticker.source).downloadAsync()
    if (!bundled.localUri) return null
    await new File(bundled.localUri).copy(target)
  }
  return {
    id,
    uri: target.uri,
    kind: 'image' as const,
    durationUs: 0,
    width: sticker.width,
    height: sticker.height,
  }
}
