import { addText } from '@trimo/core'
import { useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit, select } from '../editor-store'
import { closePanel } from '../tools/tool-store'
import { playheadUs } from '../transport'
import { EMOJI_CATEGORIES } from './emoji'

const EMOJI_SIZE = 0.15

export function EmojiPanel() {
  const [categoryKey, setCategoryKey] = useState<string>(
    EMOJI_CATEGORIES[0].key
  )
  const category =
    EMOJI_CATEGORIES.find((candidate) => candidate.key === categoryKey) ??
    EMOJI_CATEGORIES[0]
  return (
    <div className='flex flex-col gap-3'>
      <ToggleGroup
        type='single'
        aria-label={strings.stickers.emoji}
        value={category.key}
        onValueChange={(value) => {
          if (value) setCategoryKey(value)
        }}
        className='w-full'
      >
        {EMOJI_CATEGORIES.map((option) => (
          <ToggleGroupItem
            key={option.key}
            value={option.key}
            aria-label={strings.stickers.categories[option.key]}
            className='px-1'
          >
            <option.icon />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div
        role='group'
        aria-label={strings.stickers.categories[category.key]}
        className='grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))]'
      >
        {category.emoji.map((emoji) => (
          <button
            key={emoji}
            type='button'
            aria-label={emoji}
            onClick={() => place(emoji)}
            className='flex aspect-square items-center justify-center rounded-md text-2xl outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50'
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )
}

const place = (emoji: string) => {
  const textId = crypto.randomUUID()
  const atUs = playheadUs()
  edit((project) =>
    addText(project, textId, atUs, emoji, {
      size: EMOJI_SIZE,
      background: false,
    })
  )
  closePanel()
  select({ scope: 'text', id: textId })
}
