import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { pickProjectFile } from './import-project'

export function ImportProjectButton() {
  const router = useRouter()
  const pick = async () => {
    const uri = await pickProjectFile()
    if (uri) router.push({ pathname: '/import', params: { uri } })
  }

  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.projects.importProject}
      android_ripple={RIPPLE}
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
        tintColor={Colors.textSecondary}
      />
    </Pressable>
  )
}

const RIPPLE = { color: Colors.border, borderless: true, radius: 22 }

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
