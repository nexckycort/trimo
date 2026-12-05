import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { pickProjectFile } from './import-project'
import { importRoute } from './import-route'

export function ImportProjectButton() {
  const colors = useColors()
  const router = useRouter()
  const pick = async () => {
    const uri = await pickProjectFile()
    if (uri) router.push(importRoute(uri))
  }

  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.projects.importProject}
      android_ripple={{ color: colors.border, borderless: true, radius: 22 }}
      hitSlop={Spacing.sm}
      onPress={() => void pick()}
      style={styles.button}
    >
      <SymbolView
        name={{
          ios: 'square.and.arrow.down',
          android: 'download',
          web: 'download',
        }}
        size={24}
        tintColor={colors.mutedForeground}
      />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
