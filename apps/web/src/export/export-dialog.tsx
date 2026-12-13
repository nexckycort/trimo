import {
  type ExportFormat,
  EXPORT_QUALITIES,
  exportVideoBitrate,
  frameRateHint,
  projectEndUs,
  resolutionHint,
  type ExportSettings,
} from '@trimo/core'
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
  GifFields,
  LoudnessField,
  SizeLimitField,
  SubtitlesField,
} from './export-extras'
import { Setting } from './export-fields'
import { CODECS } from './export-settings'
import { useExportSettings } from './use-export-settings'

const labels = strings.export
const copy = strings.webExport
const megabits = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
const CODEC_LABELS = { h264: 'H.264', hevc: 'HEVC' }
const FORMATS: readonly ExportFormat[] = ['video', 'gif', 'audio', 'fcpxml']

export function ExportDialog({
  onClose,
  onExport,
}: {
  onClose: () => void
  onExport: (settings: ExportSettings) => void
}) {
  const state = useExportSettings()
  const settings = state.settings
  const kind = state.kind
  return (
    <DialogContent className='max-h-[calc(100dvh-2rem)] overflow-y-auto'>
      <DialogTitle>{labels.title}</DialogTitle>
      <DialogDescription>
        {kind === 'video'
          ? labels.videoSummary(
              `${settings.resolution.width}×${settings.resolution.height}`,
              state.estimate
            )
          : copy.summary(copy.formats[kind], state.estimate)}
      </DialogDescription>
      <Setting
        label={copy.format}
        hint={copy.formatHints[kind]}
        value={kind}
        options={FORMATS.map((format) => ({
          value: format,
          label: copy.formats[format],
          disabled: format === 'audio' && !state.canExportAudio,
        }))}
        select={(format) => state.prefer({ format })}
      />
      {kind === 'audio' && !state.canExportAudio ? (
        <p className='text-sm text-muted-foreground'>{state.audioHint}</p>
      ) : null}
      {kind === 'video' ? <VideoFields state={state} /> : null}
      {kind === 'gif' ? (
        <div className='grid grid-cols-2 gap-4'>
          <GifFields state={state} />
          <p className='col-span-2 text-xs text-muted-foreground'>
            {copy.gifHint}
          </p>
        </div>
      ) : null}
      {kind === 'audio' && state.canExportAudio ? (
        <div className='grid grid-cols-2 gap-4'>
          <Setting
            label={copy.audioContainer}
            value={settings.audioContainer}
            options={(['m4a', 'wav'] as const).map((value) => ({
              value,
              label: copy.audioContainers[value],
            }))}
            select={(audioContainer) => state.prefer({ audioContainer })}
          />
          <LoudnessField state={state} />
        </div>
      ) : null}
      {kind === 'fcpxml' ? (
        <p className='rounded-md bg-muted p-3 text-sm'>{copy.fcpxmlNote}</p>
      ) : null}
      {kind !== 'gif' ? <SubtitlesField state={state} /> : null}
      <ExportNotices state={state} />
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

type State = ReturnType<typeof useExportSettings>

function VideoFields({ state }: { state: State }) {
  const project = useProject()
  const settings = state.settings
  return (
    <div className='grid grid-cols-2 gap-4'>
      <Setting
        label={labels.resolution}
        hint={
          labels.resolutionHints[resolutionHint(settings.resolution.shortSide)]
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
          megabits.format(
            exportVideoBitrate(settings, projectEndUs(project)) / 1_000_000
          )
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
      <SizeLimitField state={state} />
      <LoudnessField state={state} />
    </div>
  )
}

function ExportNotices({ state }: { state: State }) {
  return (
    <>
      {state.gifTooLong ? (
        <p role='alert' className='text-sm text-destructive'>
          {copy.gifTooLong(state.gifLimitSeconds)}
        </p>
      ) : null}
      {state.audio === 'opus' &&
      (state.kind === 'video' ||
        (state.kind === 'audio' && state.settings.audioContainer === 'm4a')) ? (
        <p className='rounded-md bg-muted p-3 text-sm'>{copy.opusWarning}</p>
      ) : null}
      {state.unsupported ? (
        <p role='alert' className='text-sm text-destructive'>
          {copy.unsupported}
        </p>
      ) : null}
    </>
  )
}
