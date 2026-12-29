import { MIN_CLIP_US, MIN_TEXT_US, projectDurationUs } from '@trimo/core'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { EmojiPanel } from './emoji-panel'
import { StickerPanel } from './sticker-panel'

export const stickerTools: Tool[] = [
  {
    id: 'text.stickers',
    label: strings.stickers.stickers,
    symbol: { ios: 'seal', android: 'sticky_note_2', web: 'sticky_note_2' },
    scope: 'menu:text',
    order: 300,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    get panel() {
      return StickerPanel
    },
  },
  {
    id: 'text.emoji',
    label: strings.stickers.emoji,
    symbol: { ios: 'face.smiling', android: 'mood', web: 'mood' },
    scope: 'menu:text',
    order: 310,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    get panel() {
      return EmojiPanel
    },
    snapPoints: [340],
  },
]
