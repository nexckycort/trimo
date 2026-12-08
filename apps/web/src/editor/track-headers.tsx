import { setMainTrackMuted } from '@trimo/core'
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
import { TRACK_HEIGHT, TRACK_TOP } from './timeline/metrics'

export function TrackHeaders({ mainTrackMuted }: { mainTrackMuted: boolean }) {
  const label = mainTrackMuted
    ? strings.audio.unmuteMainTrack
    : strings.audio.muteMainTrack
  return (
    <div
      className='absolute inset-x-0 flex items-center justify-center'
      style={{ top: TRACK_TOP, height: TRACK_HEIGHT }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant='ghost'
            size='icon'
            aria-label={label}
            className={
              mainTrackMuted
                ? 'text-destructive hover:text-destructive'
                : undefined
            }
            onClick={() =>
              edit((project) =>
                setMainTrackMuted(project, !project.mainTrackMuted)
              )
            }
          >
            {mainTrackMuted ? (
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
