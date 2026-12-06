import {
  COMPRESS_PRESETS,
  type CompressPreset,
  type CompressTarget,
  compressPlan,
} from '@trimo/core'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatBytes } from '@/export/format-bytes'
import { strings } from '@/i18n/strings'
import type { SourceVideo } from './compress-job'
import { savedPercent, sizeRange } from './size'

const copy = strings.compress

export function CompressOptions({
  source,
  onStart,
}: {
  source: SourceVideo
  onStart: (target: CompressTarget) => void
}) {
  const range = sizeRange(source.bytes)
  const [preset, setPreset] = useState<CompressPreset>('whatsapp')
  const [megabytes, setMegabytes] = useState(range.initial)
  const target = {
    preset,
    megabytes,
    hevc: source.hevc,
    maxFrameRate: source.maxFrameRate,
  }
  const plan = compressPlan(source, target)
  const outputBytes = plan.keepsOriginal ? source.bytes : plan.estimatedBytes
  return (
    <div className='space-y-5'>
      <p className='text-sm text-muted-foreground'>
        {copy.selection(1, formatBytes(source.bytes))}
      </p>
      <div className='space-y-2'>
        <p className='text-sm font-medium'>{copy.target}</p>
        <ToggleGroup
          type='single'
          value={preset}
          aria-label={copy.target}
          onValueChange={(value) => {
            const option = COMPRESS_PRESETS.find((item) => item === value)
            if (option) setPreset(option)
          }}
        >
          {COMPRESS_PRESETS.map((item) => (
            <ToggleGroupItem value={item} key={item}>
              {copy.presets[item]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className='text-sm text-muted-foreground'>{copy.hints[preset]}</p>
      </div>
      {preset === 'size' ? (
        <div className='space-y-2'>
          <p className='text-sm font-medium'>{copy.maxSize}</p>
          <div className='flex items-center gap-3'>
            <Slider
              value={[megabytes]}
              min={range.min}
              max={range.max}
              step={1}
              onValueChange={([value = range.min]) => setMegabytes(value)}
              aria-label={copy.maxSize}
              aria-valuetext={copy.megabytes(megabytes)}
            />
            <output className='shrink-0 text-sm tabular-nums'>
              {copy.megabytes(megabytes)}
            </output>
          </div>
        </div>
      ) : null}
      <p className='font-medium'>
        {copy.estimate(
          formatBytes(source.bytes),
          formatBytes(outputBytes),
          savedPercent(source.bytes, outputBytes)
        )}
      </p>
      {plan.fitsTarget ? null : (
        <p className='text-sm text-muted-foreground'>
          {copy.tooLong(formatBytes(outputBytes))}
        </p>
      )}
      <Button onClick={() => onStart(target)}>{copy.start}</Button>
    </div>
  )
}
