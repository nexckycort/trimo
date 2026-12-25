import type { TextTemplateLayer } from '@trimo/core'
import { textBoxStyle, textLookStyle, textTileStyle } from './text-look'

type Look = Pick<
  TextTemplateLayer,
  'font' | 'color' | 'background' | 'stroke' | 'shadow'
>

export function TemplateSample({ look, words }: { look: Look; words: string }) {
  return (
    <span
      className='flex h-12 w-full items-center justify-center overflow-hidden rounded-md px-1'
      style={textTileStyle}
    >
      <span
        className='truncate text-base'
        style={{
          ...textLookStyle(look),
          ...(look.background ? textBoxStyle : null),
        }}
      >
        {words.split('\n')[0]}
      </span>
    </span>
  )
}
