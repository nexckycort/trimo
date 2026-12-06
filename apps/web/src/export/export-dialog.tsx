import {
  canExportAudioOnly,
  estimateExportBytes,
  EXPORT_QUALITIES,
  exportFrameRates,
  exportResolutions,
  exportVideoBitrate,
  type ExportSettings,
  frameRateHint,
  preferredExportSettings,
  projectHasAudio,
  resolutionHint,
  toEngineTimeline,
} from '@trimo/core'
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { useProject } from '@/editor/editor-store'
import { language, strings } from '@/i18n/strings'
import {
  CODECS,
  loadExportPreference,
  saveExportPreference,
  sourceFrameRate,
  supportedAudio,
  supportsVideo,
} from './export-settings'
import { formatBytes } from './format-bytes'

const labels = strings.export
const copy = strings.webExport
const megabits = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
const CODEC_LABELS = { h264: 'H.264', hevc: 'HEVC' }
export function ExportDialog({
  onClose,
  onExport,
}: {
  onClose: () => void
  onExport: (settings: ExportSettings) => void
}) {
  const state = useExportSettings()
  const settings = state.settings
  return (
    <DialogContent>
      <DialogTitle>{labels.title}</DialogTitle>
      <DialogDescription>
        {settings.audioOnly
          ? copy.audioSummary(
              state.audio === 'aac' ? 'M4A' : 'MP4',
              state.summary
            )
          : labels.videoSummary(
              `${settings.resolution.width}×${settings.resolution.height}`,
              state.summary
            )}
      </DialogDescription>
      {settings.audioOnly ? null : (
        <div className='grid grid-cols-2 gap-4'>
          <Setting
            label={labels.resolution}
            hint={
              labels.resolutionHints[
                resolutionHint(settings.resolution.shortSide)
              ]
            }
            value={settings.resolution.shortSide}
            options={state.resolutions.map((size) => ({
              value: size.shortSide,
              label: size.label,
            }))}
            select={(shortSide) => state.prefer({ shortSide })}
          />
          <Setting
            label={labels.frameRate}
            hint={labels.frameRateHints[frameRateHint(settings.fps)]}
            value={settings.fps}
            options={state.rates.map((fps) => ({
              value: fps,
              label: labels.fps(fps),
            }))}
            select={(fps) => state.prefer({ fps })}
          />
          <Setting
            label={labels.quality}
            hint={labels.bitrate(
              megabits.format(exportVideoBitrate(settings) / 1_000_000)
            )}
            value={settings.quality}
            options={EXPORT_QUALITIES.map((quality) => ({
              value: quality,
              label: labels.qualities[quality],
            }))}
            select={(quality) => state.prefer({ quality })}
          />
          <Setting
            label={labels.codec}
            hint={labels.codecs[settings.codec]}
            value={settings.codec}
            options={CODECS.map((item) => ({
              value: item,
              label: CODEC_LABELS[item],
              disabled: !state.video?.[item],
            }))}
            select={(value) => state.prefer({ codec: value })}
          />
        </div>
      )}
      <label className='flex items-start gap-2 text-sm'>
        <input
          className='mt-1 accent-primary'
          type='checkbox'
          checked={settings.audioOnly}
          disabled={!state.canExportAudio}
          onChange={(event) =>
            state.prefer({ audioOnly: event.target.checked })
          }
        />
        <span>
          {labels.audioOnly}
          <span className='block text-muted-foreground'>{state.audioHint}</span>
        </span>
      </label>
      {state.audio === 'opus' ? (
        <p className='rounded-md bg-muted p-3 text-sm'>{copy.opusWarning}</p>
      ) : null}
      {state.unsupported ? (
        <p role='alert' className='text-sm text-destructive'>
          {copy.unsupported}
        </p>
      ) : null}
      <DialogFooter>
        <Button variant='outline' onClick={onClose}>
          {strings.webProjects.cancel}
        </Button>
        <Button disabled={!state.ready} onClick={() => onExport(settings)}>
          {labels.title}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function Setting<T extends string | number>({
  label,
  hint,
  options,
  value,
  select,
}: {
  label: string
  hint: string
  options: readonly { value: T; label: string; disabled?: boolean }[]
  value: T
  select: (option: T) => void
}) {
  const hintId = useId()
  return (
    <label className='grid content-start gap-1.5 text-sm font-medium'>
      {label}
      <select
        aria-describedby={hintId}
        className='min-w-0 rounded-md border bg-background px-2 py-1.5 text-foreground'
        value={value}
        onChange={(event) => {
          const selected = options.find(
            (option) => String(option.value) === event.target.value
          )
          if (selected) select(selected.value)
        }}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      <span id={hintId} className='text-xs font-normal text-muted-foreground'>
        {hint}
      </span>
    </label>
  )
}

function useExportSettings() {
  const project = useProject()
  const [preference, setPreference] = useState(loadExportPreference)
  const [maxFps, setMaxFps] = useState(0)
  const [audio, setAudio] =
    useState<Awaited<ReturnType<typeof supportedAudio>>>()
  const rates = exportFrameRates(project, maxFps)
  const resolutions = exportResolutions(project)
  const preferred = preferredExportSettings(project, preference, rates)
  const canExportAudio = canExportAudioOnly(project)
  const audioOnly = canExportAudio && preference.audioOnly === true
  const video = useVideoSupport(preferred, audioOnly)
  const codec =
    video?.[preferred.codec] === false
      ? (CODECS.find((option) => video[option]) ?? preferred.codec)
      : preferred.codec
  const settings = { ...preferred, codec, audioOnly }
  const summary = formatBytes(estimateExportBytes(project, settings))
  const ready = Boolean(audio && (audioOnly || video?.[codec]))
  const unsupported = audio === null || (!audioOnly && video && !video[codec])
  const audioHint = canExportAudio
    ? labels.audioOnlyHint
    : projectHasAudio(project)
      ? labels.audioOnlyNeedsNormalSpeed
      : labels.audioOnlyNoAudio

  useEffect(() => {
    let current = true
    void sourceFrameRate(toEngineTimeline(project))
      .catch(() => 0)
      .then((rate) => {
        if (current) setMaxFps(rate)
      })
    return () => {
      current = false
    }
  }, [project])

  useEffect(() => {
    void supportedAudio().then(setAudio)
  }, [])

  const prefer = (patch: typeof preference) => {
    const next = { ...preference, ...patch }
    setPreference(next)
    saveExportPreference(next)
  }
  return {
    audio,
    audioHint,
    canExportAudio,
    prefer,
    rates,
    ready,
    resolutions,
    settings,
    summary,
    unsupported,
    video,
  }
}

function useVideoSupport(settings: ExportSettings, audioOnly: boolean) {
  const width = settings.resolution.width
  const height = settings.resolution.height
  const fps = settings.fps
  const h264 = exportVideoBitrate({ ...settings, codec: 'h264' })
  const hevc = exportVideoBitrate({ ...settings, codec: 'hevc' })
  const key = `${width}:${height}:${fps}:${h264}:${hevc}`
  const [checked, setChecked] = useState<{
    key: string
    h264: boolean
    hevc: boolean
  }>()
  useEffect(() => {
    if (audioOnly) return undefined
    let current = true
    void Promise.all([
      supportsVideo('h264', width, height, fps, h264),
      supportsVideo('hevc', width, height, fps, hevc),
    ]).then(([h264Supported, hevcSupported]) => {
      if (current) setChecked({ key, h264: h264Supported, hevc: hevcSupported })
    })
    return () => {
      current = false
    }
  }, [audioOnly, width, height, fps, h264, hevc, key])
  return checked?.key === key ? checked : undefined
}
