import { type SoundEffect, US_PER_SECOND } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { FavoriteButton } from '../library/favorite-button'

export const SoundRow = memo(function SoundRow({
  sound,
  playing,
  favorite,
  onPlay,
  onStop,
  onAdd,
  onToggleFavorite,
}: {
  sound: SoundEffect
  playing: boolean
  favorite: boolean
  onPlay: (sound: SoundEffect) => Promise<void>
  onStop: () => void
  onAdd: (sound: SoundEffect) => Promise<void>
  onToggleFavorite: (id: string) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const name = strings.sounds.names[sound.id]
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={
          playing ? strings.sounds.stop(name) : strings.sounds.play(name)
        }
        testID={`sound-${sound.id}`}
        onPress={() => (playing ? onStop() : void onPlay(sound))}
        style={styles.listen}
      >
        <View style={[styles.disc, playing && styles.active]}>
          <SymbolView
            name={playing ? STOP : PLAY}
            size={18}
            tintColor={playing ? colors.primaryForeground : colors.foreground}
          />
        </View>
        <View style={styles.names}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.duration}>
            {`${(sound.durationUs / US_PER_SECOND).toFixed(1)} s`}
          </Text>
        </View>
      </Pressable>
      <FavoriteButton
        label={
          favorite
            ? strings.sounds.removeFavorite(name)
            : strings.sounds.addFavorite(name)
        }
        favorite={favorite}
        testID={`sound-${sound.id}-favorite`}
        onToggle={() => onToggleFavorite(sound.id)}
      />
      <Button
        variant='secondary'
        size='icon'
        testID={`sound-${sound.id}-add`}
        accessibilityLabel={strings.sounds.add(name)}
        onPress={() => void onAdd(sound)}
      >
        <ButtonIcon name={ADD} />
      </Button>
    </View>
  )
})

const PLAY = {
  ios: 'play.fill',
  android: 'play_arrow',
  web: 'play_arrow',
} as const

const STOP = { ios: 'stop.fill', android: 'stop', web: 'stop' } as const

const ADD = { ios: 'plus', android: 'add', web: 'add' } as const

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  listen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
  },
  disc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  active: { backgroundColor: colors.primary },
  names: { flex: 1 },
  name: { color: colors.foreground, fontSize: 15 },
  duration: { color: colors.mutedForeground, fontSize: 12 },
}))
