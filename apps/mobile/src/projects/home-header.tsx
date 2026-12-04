import { Link, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useCompressQueue } from '@/compress/use-compress'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { pickVideos } from '@/lib/media-import'
import { ImportProjectButton } from '@/project-io/import-project-button'

export function HomeHeader() {
  const { push } = useRouter()

  const compress = async () => {
    const videos = await pickVideos()
    if (videos.length === 0) return
    useCompressQueue.setState({ videos })
    push('/compress')
  }

  return (
    <View style={styles.header}>
      <Text style={styles.heading}>Trimo</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.compress.open}
          android_ripple={RIPPLE}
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
            tintColor={Colors.textSecondary}
          />
        </Pressable>
        <ImportProjectButton />
        <Link href='/brand' asChild>
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={strings.brand.open}
            android_ripple={RIPPLE}
            hitSlop={Spacing.sm}
            style={styles.button}
          >
            <SymbolView
              name={{ ios: 'paintpalette', android: 'palette', web: 'palette' }}
              size={24}
              tintColor={Colors.textSecondary}
            />
          </Pressable>
        </Link>
        <Link href='/about' asChild>
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={strings.projects.about}
            android_ripple={RIPPLE}
            hitSlop={Spacing.sm}
            style={styles.button}
          >
            <SymbolView
              name={{ ios: 'info.circle', android: 'info', web: 'info' }}
              size={24}
              tintColor={Colors.textSecondary}
            />
          </Pressable>
        </Link>
      </View>
    </View>
  )
}

const RIPPLE = { color: Colors.border, borderless: true, radius: 22 }

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  heading: { color: Colors.text, fontSize: 32, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: Spacing.xs },
  button: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
