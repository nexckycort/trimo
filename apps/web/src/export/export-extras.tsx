import {
  GIF_FRAME_RATES,
  GIF_WIDTHS,
  LOUDNESS_TARGETS,
  MAX_SIZE_LIMIT_MEGABYTES,
  MIN_SIZE_LIMIT_MEGABYTES,
  type SubtitleFormat,
} from '@trimo/core'
import { useRef, useState } from 'react'
import { strings } from '@/i18n/strings'
import { Setting } from './export-fields'
import type { useExportSettings } from './use-export-settings'

const copy = strings.webExport

type State = ReturnType<typeof useExportSettings>

export function LoudnessField({ state }: { state: State }) {
  const loudness = state.settings.loudness
  return (
    <Setting
      label={copy.loudness}
      hint={loudness === 'off' ? copy.loudnessOff : copy.loudnessHint}
      value={loudness}
      options={LOUDNESS_TARGETS.map((target) => ({
        value: target,
        label: copy.loudnessOptions[target],
      }))}
      select={(value) => state.prefer({ loudness: value })}
    />
  )
}

type SizeChoice = 'none' | 'under10' | 'custom'

const validSize = (megabytes: number) =>
  megabytes >= MIN_SIZE_LIMIT_MEGABYTES && megabytes <= MAX_SIZE_LIMIT_MEGABYTES

const sizeChoice = (megabytes: number | null, custom: boolean): SizeChoice => {
  if (megabytes === null) return custom ? 'custom' : 'none'
  return !custom && megabytes === 10 ? 'under10' : 'custom'
}

const sizeHint = (state: State) => {
  if (state.sizeTooSmall) return copy.sizeLimitTooSmall(state.minimumSize)
  return state.settings.sizeLimitBytes === null
    ? copy.sizeLimitNone
    : copy.sizeLimitHint
}

const parsedSize = (text: string) => (text ? Number(text) : Number.NaN)

export function SizeLimitField({ state }: { state: State }) {
  const limit = state.settings.sizeLimitBytes
  const megabytes = limit === null ? null : limit / 1_000_000
  const [custom, setCustom] = useState(false)
  const choice = sizeChoice(megabytes, custom)
  const [text, setText] = useState(String(megabytes ?? 25))
  return (
    <div className='grid content-start gap-1.5'>
      <Setting
        label={copy.sizeLimit}
        value={choice}
        options={(['none', 'under10', 'custom'] as const).map((value) => ({
          value,
          label: copy.sizeLimitOptions[value],
        }))}
        select={(value) => {
          setCustom(value === 'custom')
          const sizes = {
            none: null,
            under10: 10,
            custom: parsedSize(text) || 25,
          }
          state.prefer({ sizeLimitMegabytes: sizes[value] })
        }}
      />
      {choice === 'custom' ? (
        <CustomSize
          text={text}
          onChange={(value) => {
            setText(value)
            if (validSize(parsedSize(value)))
              state.prefer({ sizeLimitMegabytes: parsedSize(value) })
          }}
        />
      ) : null}
      <span
        role={state.sizeTooSmall ? 'alert' : undefined}
        className={
          state.sizeTooSmall
            ? 'text-xs text-destructive'
            : 'text-xs text-muted-foreground'
        }
      >
        {sizeHint(state)}
      </span>
    </div>
  )
}

function CustomSize(props: { text: string; onChange: (text: string) => void }) {
  return (
    <label className='grid gap-1 text-xs font-medium'>
      {copy.sizeLimitCustom}
      <input
        aria-invalid={!validSize(parsedSize(props.text))}
        className='rounded-md border bg-background px-2 py-1.5 text-sm text-foreground'
        type='number'
        inputMode='decimal'
        min={MIN_SIZE_LIMIT_MEGABYTES}
        max={MAX_SIZE_LIMIT_MEGABYTES}
        step='any'
        value={props.text}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  )
}

export function GifFields({ state }: { state: State }) {
  const gif = state.settings.gif
  return (
    <>
      <Setting
        label={copy.gifWidth}
        value={gif.width}
        options={GIF_WIDTHS.map((width) => ({
          value: width,
          label: copy.gifWidthOption(width),
        }))}
        select={(gifWidth) => state.prefer({ gifWidth })}
      />
      <Setting
        label={copy.gifFrameRate}
        value={gif.fps}
        options={GIF_FRAME_RATES.map((fps) => ({
          value: fps,
          label: strings.export.fps(fps),
        }))}
        select={(gifFps) => state.prefer({ gifFps })}
      />
    </>
  )
}

const SUBTITLE_CHOICES: Record<
  'srt' | 'vtt' | 'both',
  readonly SubtitleFormat[]
> = { srt: ['srt'], vtt: ['vtt'], both: ['srt', 'vtt'] }

const choiceOf = (formats: readonly SubtitleFormat[]) =>
  formats.length > 1 ? 'both' : formats[0] === 'vtt' ? 'vtt' : 'srt'

export function SubtitlesField({ state }: { state: State }) {
  const formats = state.settings.subtitles
  const enabled = formats.length > 0
  const remembered = useRef<'srt' | 'vtt' | 'both'>('srt')
  return (
    <div className='grid gap-2'>
      <label className='flex items-start gap-2 text-sm'>
        <input
          className='mt-1 accent-primary'
          type='checkbox'
          checked={enabled}
          disabled={!state.subtitlesAvailable}
          onChange={(event) =>
            state.prefer({
              subtitles: event.target.checked
                ? SUBTITLE_CHOICES[remembered.current]
                : [],
            })
          }
        />
        <span>
          {copy.subtitles}
          <span className='block text-muted-foreground'>
            {state.subtitlesAvailable ? copy.subtitlesHint : copy.subtitlesNone}
          </span>
        </span>
      </label>
      {enabled ? (
        <Setting
          label={copy.subtitleFormat}
          value={choiceOf(formats)}
          options={(['srt', 'vtt', 'both'] as const).map((value) => ({
            value,
            label: copy.subtitleFormats[value],
          }))}
          select={(value) => {
            remembered.current = value
            state.prefer({ subtitles: SUBTITLE_CHOICES[value] })
          }}
        />
      ) : null}
    </div>
  )
}
