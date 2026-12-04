import { setMainTrackMuted } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { StyleSheet } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { MIN_TOUCH, space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { TRACK_HEIGHT, TRACK_TOP } from '../timeline/geometry'

export function MainTrackMuteButton() {
  const muted = useEditor(
    (state) => state.history.present.mainTrackMuted ?? false
  )
  const edit = useEditor((state) => state.edit)

  return (
    <Button
      variant='secondary'
      size='icon'
      style={styles.button}
      accessibilityLabel={
        muted ? strings.audio.unmuteMainTrack : strings.audio.muteMainTrack
      }
      onPress={() => {
        void Haptics.selectionAsync()
        edit((current) => setMainTrackMuted(current, !current.mainTrackMuted))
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
    top: TRACK_TOP + (TRACK_HEIGHT - MIN_TOUCH) / 2,
  },
})
