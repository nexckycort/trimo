import { audioTrackCount, audioTrackOf, setAudioTrackMuted } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { StyleSheet } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { AUDIO_HEIGHT } from '../timeline/geometry'
import { rowTop } from '../timeline/lane-rows'

export function AudioTrackMuteButtons({ audioTop }: { audioTop: number }) {
  const count = useEditor((state) => audioTrackCount(state.history.present))
  return Array.from({ length: count }, (_, track) => (
    <AudioTrackMuteButton
      key={track}
      track={track}
      top={rowTop(audioTop, AUDIO_HEIGHT, track)}
    />
  ))
}

function AudioTrackMuteButton({ track, top }: { track: number; top: number }) {
  const muted = useEditor(
    (state) => audioTrackOf(state.history.present, track).muted
  )
  const edit = useEditor((state) => state.edit)

  return (
    <Button
      variant='secondary'
      size='sm'
      style={[styles.button, { top }]}
      accessibilityLabel={
        muted
          ? strings.audio.unmuteAudioTrack(track + 1)
          : strings.audio.muteAudioTrack(track + 1)
      }
      accessibilityState={{ selected: muted }}
      onPress={() => {
        void Haptics.selectionAsync()
        edit((current) =>
          setAudioTrackMuted(
            current,
            track,
            !audioTrackOf(current, track).muted
          )
        )
      }}
    >
      <ButtonIcon
        name={
          muted
            ? {
                ios: 'speaker.slash.fill',
                android: 'volume_off',
                web: 'volume_off',
              }
            : {
                ios: 'speaker.wave.2.fill',
                android: 'volume_up',
                web: 'volume_up',
              }
        }
      />
    </Button>
  )
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: space.sm,
    minHeight: AUDIO_HEIGHT,
    height: AUDIO_HEIGHT,
    paddingHorizontal: space.sm,
  },
})
