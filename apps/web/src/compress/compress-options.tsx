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
  sources,
  onStart,
}: {
  sources: readonly SourceVideo[]
  onStart: (target: CompressTarget) => void
}) {
  const range = sizeRange(Math.max(...sources.map((source) => source.bytes)))
  const [preset, setPreset] = useState<CompressPreset>('whatsapp')
  const [megabytes, setMegabytes] = useState(range.initial)
  const target = {
    preset,
    megabytes,
    hevc: sources.every((source) => source.hevc),
    maxFrameRate: Math.max(...sources.map((source) => source.maxFrameRate)),
  }
  const plans = sources.map((source) => compressPlan(source, target))
  const beforeBytes = sources.reduce((sum, source) => sum + source.bytes, 0)
  const outputBytes = plans.reduce(
    (sum, plan, index) =>
      sum +
      (plan.keepsOriginal ? (sources[index]?.bytes ?? 0) : plan.estimatedBytes),
    0
  )
  const overflow = plans.find((plan) => !plan.fitsTarget)
  return (
    <div className='space-y-5'>
      <p className='text-sm text-muted-foreground'>
        {copy.selection(sources.length, formatBytes(beforeBytes))}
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
          formatBytes(beforeBytes),
          formatBytes(outputBytes),
          savedPercent(beforeBytes, outputBytes)
        )}
      </p>
      {overflow ? (
        <p className='text-sm text-muted-foreground'>
          {copy.tooLong(formatBytes(overflow.estimatedBytes))}
        </p>
      ) : null}
      <Button onClick={() => onStart(target)}>{copy.start}</Button>
    </div>
  )
}
