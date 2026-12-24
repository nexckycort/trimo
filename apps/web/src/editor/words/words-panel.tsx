import {
  type Project,
  type SpanStyle,
  spanStyleAt,
  styleTextRange,
  type TextOverlay,
  type WordRange,
  wordRanges,
} from '@trimo/core'
import { useState } from 'react'
import FormatClearIcon from '~icons/material-symbols/format-clear'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { edit } from '../editor-store'
import { ColorSwatches } from '../text/color-swatches'
import { FontList } from '../text/font-list'
import { fontStyle } from '../text/fonts'
import { withFont } from '../text/my-fonts-store'
import { useSelectedText } from '../text/selected-text'

const SIZES = [
  { key: 'small', scale: 0.75 },
  { key: 'normal', scale: 1 },
  { key: 'large', scale: 1.5 },
  { key: 'huge', scale: 2 },
] as const

const SAME_FONT = 'same'

export function WordsPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <WordsEditor key={`${text.id}:${text.text}`} text={text} />
}

function WordsEditor({ text }: { text: TextOverlay }) {
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set())
  const words = wordRanges(text.text)
  const chosen = words.filter((_, index) => picked.has(index))
  const current = sharedWordStyle(text, chosen)
  const disabled = chosen.length === 0
  const size = SIZES.find((option) => option.scale === current.sizeScale)
  const styled = (project: Project, style: SpanStyle) =>
    (chosen.length > 0 ? chosen : [{ start: 0, end: text.text.length }]).reduce(
      (next, range) =>
        styleTextRange(next, text.id, range.start, range.end, style),
      project
    )
  const apply = (style: SpanStyle) => edit((project) => styled(project, style))
  if (words.length === 0)
    return (
      <p className='text-sm text-muted-foreground'>{strings.webText.noWords}</p>
    )
  return (
    <div className='flex flex-col gap-4'>
      <p className='text-xs text-muted-foreground'>{strings.words.pick}</p>
      <div className='flex flex-wrap gap-1.5'>
        {words.map((word, index) => (
          <WordChip
            key={word.start}
            word={word.word}
            text={text}
            style={spanStyleAt(text.spans ?? [], word.start, word.end)}
            selected={picked.has(index)}
            onToggle={() =>
              setPicked((previous) =>
                previous.has(index)
                  ? new Set([...previous].filter((item) => item !== index))
                  : new Set([...previous, index])
              )
            }
          />
        ))}
      </div>
      <div className='flex items-center justify-between gap-2'>
        <ColorSwatches
          label={strings.words.color}
          value={current.color ?? undefined}
          disabled={disabled}
          change={(project, color) => styled(project, { color })}
        />
        <Button
          variant='ghost'
          size='icon'
          aria-label={strings.words.reset}
          onClick={() => apply({ font: null, color: null, sizeScale: null })}
        >
          <FormatClearIcon />
        </Button>
      </div>
      <ToggleGroup
        type='single'
        aria-label={strings.words.size}
        value={disabled ? '' : (size?.key ?? '')}
        disabled={disabled}
        onValueChange={(key) => {
          const next = SIZES.find((option) => option.key === key)
          if (next) apply({ sizeScale: next.scale === 1 ? null : next.scale })
        }}
        className='w-full'
      >
        {SIZES.map((option) => (
          <ToggleGroupItem
            key={option.key}
            value={option.key}
            aria-label={strings.words.sizes[option.key].label}
          >
            {strings.words.sizes[option.key].short}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <FontList
        selected={disabled ? '' : current.font}
        sample={chosen.map((word) => word.word).join(' ') || text.text}
        leading={{
          id: SAME_FONT,
          label: strings.words.sameFont,
          category: 'sans',
        }}
        disabled={disabled}
        className='max-h-64 overflow-y-auto'
        onChoose={(value) =>
          edit((project) =>
            styled(value === SAME_FONT ? project : withFont(project, value), {
              font: value === SAME_FONT ? null : value,
            })
          )
        }
      />
    </div>
  )
}

function WordChip({
  word,
  text,
  style,
  selected,
  onToggle,
}: {
  word: string
  text: TextOverlay
  style: SpanStyle
  selected: boolean
  onToggle: () => void
}) {
  return (
    <button
      type='button'
      aria-pressed={selected}
      onClick={onToggle}
      className={cn(
        'flex min-h-9 flex-col items-center justify-center gap-0.5 rounded-md border bg-muted px-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        selected && 'border-tint ring-1 ring-tint'
      )}
    >
      <span style={fontStyle(style.font ?? text.font)}>{word}</span>
      <span
        aria-hidden
        className='h-0.5 w-4 rounded-full'
        style={{ backgroundColor: style.color ?? text.color }}
      />
    </button>
  )
}

const sharedWordStyle = (text: TextOverlay, words: readonly WordRange[]) => {
  const found = words.map((word) =>
    spanStyleAt(text.spans ?? [], word.start, word.end)
  )
  const first = found[0]
  const font = first?.font ?? SAME_FONT
  const sizeScale = first?.sizeScale ?? 1
  return {
    font: found.every((style) => (style.font ?? SAME_FONT) === font)
      ? font
      : '',
    color: found.every((style) => style.color === first?.color)
      ? first?.color
      : undefined,
    sizeScale: found.every((style) => (style.sizeScale ?? 1) === sizeScale)
      ? sizeScale
      : null,
  }
}
