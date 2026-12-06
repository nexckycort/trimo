import { MEDIA_CATEGORIES, type MediaCategory, mediaIn } from '@trimo/core'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { openPanel } from '../tools/tool-store'
import { transport } from '../transport'
import { placeBrandMedia } from './brand-media'
import { BrandResource } from './brand-resource'
import { useBrandKit } from './brand-store'

export function BrandMediaPanel() {
  const kit = useBrandKit((value) => value)
  const [picked, setPicked] = useState<MediaCategory | null>(null)
  const category = picked ?? kit.media[0]?.category ?? 'logos'
  const media = mediaIn(kit, category)
  return (
    <div className='space-y-3'>
      <select
        aria-label={strings.brand.editorTool}
        className='h-9 w-full rounded border border-input bg-background px-2 text-sm'
        value={category}
        onChange={(event) => {
          const next = MEDIA_CATEGORIES.find(
            (item) => item === event.currentTarget.value
          )
          if (next) setPicked(next)
        }}
      >
        {MEDIA_CATEGORIES.map((item) => (
          <option key={item} value={item}>
            {strings.brand.sections[item]}
          </option>
        ))}
      </select>
      {media.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {strings.brand.editorEmpty}
        </p>
      ) : null}
      <div className='flex flex-wrap gap-2'>
        {media.map((item) => (
          <Button
            key={item.id}
            variant='outline'
            className='h-auto p-1'
            onClick={() => void placeBrandMedia(item)}
          >
            <BrandResource item={item} />
          </Button>
        ))}
      </div>
      <Button
        variant='outline'
        onClick={() => {
          transport.pause()
          openPanel('brand')
        }}
      >
        {strings.brand.openKit}
      </Button>
    </div>
  )
}
