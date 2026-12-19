import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, Text, View } from 'react-native'
import { useCompressQueue } from '@/compress/use-compress'
import { strings } from '@/i18n/strings'
import { pickVideos } from '@/lib/media-import'
import { ImportProjectButton } from '@/project-io/import-project-button'
import { createStyles, useColors } from '@/theme/use-theme'

export function HomeHeader({ onRecord }: { onRecord: () => void }) {
  const colors = useColors()
  const styles = useStyles()
  const { push } = useRouter()

  const compress = async () => {
    const videos = await pickVideos()
    if (videos.length === 0) return
    useCompressQueue.setState({ videos })
    push('/compress')
  }

  return (
    <View style={styles.header}>
      <Text accessibilityRole='header' style={styles.heading}>
        Trimo
      </Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.recorder.record}
          android_ripple={{
            color: colors.border,
            borderless: true,
            radius: 22,
          }}
          hitSlop={Spacing.sm}
          style={styles.button}
          onPress={onRecord}
        >
          <SymbolView
            name={{ ios: 'video', android: 'videocam', web: 'videocam' }}
            size={24}
            tintColor={colors.mutedForeground}
          />
        </Pressable>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.compress.open}
          android_ripple={{
            color: colors.border,
            borderless: true,
            radius: 22,
          }}
          hitSlop={Spacing.sm}
          style={styles.button}
          onPress={() => void compress()}
        >
          <SymbolView
            name={{
              ios: 'arrow.down.right.and.arrow.up.left',
              android: 'compress',
              web: 'compress',
            }}
            size={24}
            tintColor={colors.mutedForeground}
          />
        </Pressable>
        <ImportProjectButton />
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.transfer.screenTitle}
          testID='connect-pc'
          android_ripple={{
            color: colors.border,
            borderless: true,
            radius: 22,
          }}
          hitSlop={Spacing.sm}
          style={styles.button}
          onPress={() => push('/connect')}
        >
          <SymbolView
            name={{
              ios: 'wifi',
              android: 'wifi',
              web: 'wifi',
            }}
            size={24}
            tintColor={colors.mutedForeground}
          />
        </Pressable>
      </View>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  heading: { color: colors.foreground, fontSize: 36, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: Spacing.xs },
  button: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
}))
