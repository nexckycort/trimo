import { MIN_CLIP_US, MIN_TEXT_US, projectDurationUs } from '@trimo/core'
import MoodIcon from '~icons/material-symbols/mood'
import StickyNoteIcon from '~icons/material-symbols/sticky-note-2'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { EmojiPanel } from './emoji-panel'
import { StickerPanel } from './sticker-panel'

export const stickerTools: Tool[] = [
  {
    id: 'text.stickers',
    label: strings.stickers.stickers,
    icon: StickyNoteIcon,
    scope: 'menu:text',
    order: 300,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    panel: StickerPanel,
  },
  {
    id: 'text.emoji',
    label: strings.stickers.emoji,
    icon: MoodIcon,
    scope: 'menu:text',
    order: 310,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_TEXT_US,
    panel: EmojiPanel,
  },
]
