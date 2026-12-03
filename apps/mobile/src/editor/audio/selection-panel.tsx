import { deleteAudioClip, setAudioClipVolume, setClipVolume } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { VolumeSlider } from './volume-slider'

export function SelectionPanel() {
  const audioClip = useEditor((state) =>
    state.history.present.audioClips.find(
      (candidate) => candidate.id === state.selectedAudioClipId
    )
  )
  const clip = useEditor((state) =>
    state.history.present.clips.find(
      (candidate) => candidate.id === state.selectedClipId
    )
  )
  const hasSound = useEditor(
    (state) =>
      clip !== undefined &&
      state.history.present.assets[clip.assetId]?.kind === 'video'
  )
  const edit = useEditor((state) => state.edit)
  const selectAudio = useEditor((state) => state.selectAudio)

  if (audioClip)
    return (
      <VolumeControl
        label={strings.audio.musicVolume}
        value={audioClip.volume}
        onChange={(volume) =>
          edit((current) => setAudioClipVolume(current, audioClip.id, volume))
        }
      >
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.audio.deleteMusic}
          hitSlop={8}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            edit((current) => deleteAudioClip(current, audioClip.id))
            selectAudio(null)
          }}
        >
          <SymbolView
            name={{ ios: 'trash', android: 'delete', web: 'delete' }}
            size={20}
            tintColor={Colors.destructive}
          />
        </Pressable>
      </VolumeControl>
    )

  if (clip && hasSound)
    return (
      <VolumeControl
        label={strings.audio.clipVolume}
        value={clip.volume}
        onChange={(volume) =>
          edit((current) => setClipVolume(current, clip.id, volume))
        }
      />
    )

  return null
}

function VolumeControl({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: number
  onChange: (volume: number) => void
  children?: React.ReactNode
}) {
  const muted = value === 0
  return (
    <View style={styles.panel}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={muted ? strings.audio.unmute : strings.audio.mute}
        hitSlop={8}
        onPress={() => onChange(muted ? 1 : 0)}
      >
        <SymbolView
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
          size={20}
          tintColor={Colors.text}
        />
      </Pressable>
      <VolumeSlider label={label} value={value} onChange={onChange} />
      <Text style={styles.percent}>{Math.round(value * 100)}%</Text>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    bottom: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surfaceRaised,
  },
  percent: {
    minWidth: 40,
    textAlign: 'right',
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
})
