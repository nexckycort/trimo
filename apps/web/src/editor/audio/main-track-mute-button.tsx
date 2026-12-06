import { setMainTrackMuted } from '@trimo/core'
import VolumeOffIcon from '~icons/material-symbols/volume-off'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'

export function MainTrackMuteButton() {
  const muted = useToolState((state) => state.project.mainTrackMuted ?? false)
  return (
    <Button
      variant='secondary'
      aria-pressed={muted}
      onClick={() =>
        edit((project) => setMainTrackMuted(project, !project.mainTrackMuted))
      }
    >
      {muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
      {muted ? strings.audio.unmuteMainTrack : strings.audio.muteMainTrack}
    </Button>
  )
}
