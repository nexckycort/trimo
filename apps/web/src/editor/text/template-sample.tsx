import type { PlainTextLayer } from '@trimo/core'
import { textBoxStyle, textLookStyle, textTileStyle } from './text-look'

type Look = Pick<
  PlainTextLayer,
  'font' | 'color' | 'background' | 'box' | 'stroke' | 'shadow'
> & { highlight?: string }

export function TemplateSample({ look, words }: { look: Look; words: string }) {
  const line = words.split('\n')[0] ?? ''
  const spokenAt = look.highlight ? line.lastIndexOf(' ') + 1 : line.length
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
          ...(look.background &&
            look.box && {
              backgroundColor: look.box.color,
              borderRadius: look.box.tail
                ? '16px 16px 2px 16px'
                : look.box.radius * 16,
            }),
        }}
      >
        {line.slice(0, spokenAt)}
        <span style={{ color: look.highlight }}>{line.slice(spokenAt)}</span>
      </span>
    </span>
  )
}
