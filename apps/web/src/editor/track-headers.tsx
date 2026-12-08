import {
  audioTrackCount,
  audioTrackOf,
  laneLayout,
  laneRowTop,
  type Project,
  setAudioTrackMuted,
  setMainTrackMuted,
} from '@trimo/core'
import VolumeOffIcon from '~icons/material-symbols/volume-off'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { strings } from '@/i18n/strings'
import { edit } from './editor-store'
import { LANES, TRACK_HEIGHT, TRACK_TOP } from './timeline/metrics'

export function TrackHeaders({ project }: { project: Project }) {
  const audioTop = laneLayout(project, LANES).audioTop
  const mainMuted = project.mainTrackMuted ?? false
  return (
    <>
      <MuteHeader
        top={TRACK_TOP}
        height={TRACK_HEIGHT}
        muted={mainMuted}
        label={
          mainMuted
            ? strings.audio.unmuteMainTrack
            : strings.audio.muteMainTrack
        }
        onToggle={() =>
          edit((current) => setMainTrackMuted(current, !current.mainTrackMuted))
        }
      />
      {Array.from({ length: audioTrackCount(project) }, (_, track) => {
        const muted = audioTrackOf(project, track).muted
        return (
          <MuteHeader
            key={track}
            top={laneRowTop(audioTop, LANES.audioHeight, track, LANES.rowGap)}
            height={LANES.audioHeight}
            muted={muted}
            label={
              muted
                ? strings.audio.unmuteAudioTrack(track + 1)
                : strings.audio.muteAudioTrack(track + 1)
            }
            onToggle={() =>
              edit((current) =>
                setAudioTrackMuted(
                  current,
                  track,
                  !audioTrackOf(current, track).muted
                )
              )
            }
          />
        )
      })}
    </>
  )
}

function MuteHeader({
  top,
  height,
  muted,
  label,
  onToggle,
}: {
  top: number
  height: number
  muted: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <div
      className='absolute inset-x-0 flex items-center justify-center'
      style={{ top, height }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant='ghost'
            size='icon'
            aria-label={label}
            aria-pressed={muted}
            className={
              muted ? 'text-destructive hover:text-destructive' : undefined
            }
            onClick={onToggle}
          >
            {muted ? (
              <VolumeOffIcon aria-hidden />
            ) : (
              <VolumeUpIcon aria-hidden />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side='right'>{label}</TooltipContent>
      </Tooltip>
    </div>
  )
}
