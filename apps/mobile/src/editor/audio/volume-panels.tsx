import { setAudioClipVolume, setClipVolume } from '@trimo/core'
import { strings } from '@/i18n/strings'
import {
  useSelectedAudioClip,
  useSelectedClip,
  useTool,
} from '../tools/tool-context'
import { VolumeControl } from './volume-control'

export function ClipVolumePanel() {
  const clip = useSelectedClip()
  const { edit } = useTool()
  if (!clip) return null
  return (
    <VolumeControl
      label={strings.audio.clipVolume}
      value={clip.volume}
      onCommit={(volume) =>
        edit((current) => setClipVolume(current, clip.id, volume))
      }
    />
  )
}

export function AudioVolumePanel() {
  const audioClip = useSelectedAudioClip()
  const { edit } = useTool()
  if (!audioClip) return null
  return (
    <VolumeControl
      label={strings.audio.musicVolume}
      value={audioClip.volume}
      onCommit={(volume) =>
        edit((current) => setAudioClipVolume(current, audioClip.id, volume))
      }
    />
  )
}
