import { Spacing } from '@trimo/theme'
import * as SplashScreen from 'expo-splash-screen'
import { SymbolView } from 'expo-symbols'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { readable } from './layout'

export function CrashScreen({ onRetry }: { onRetry: () => void }) {
  const styles = useStyles()
  const colors = useColors()
  useEffect(() => {
    void SplashScreen.hideAsync()
  }, [])
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <SymbolView
          name={{
            ios: 'exclamationmark.triangle.fill',
            android: 'error',
            web: 'error',
          }}
          size={48}
          tintColor={colors.destructive}
        />
        <Text accessibilityRole='header' style={styles.title}>
          {strings.crash.title}
        </Text>
        <Text style={styles.body}>{strings.crash.body}</Text>
        <Button testID='crash-retry' onPress={onRetry} style={styles.button}>
          <ButtonText>{strings.crash.retry}</ButtonText>
        </Button>
      </View>
    </SafeAreaView>
  )
}

const useStyles = createStyles((colors) => ({
  screen: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  content: {
    ...readable,
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  title: {
    color: colors.foreground,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    color: colors.mutedForeground,
    fontSize: 15,
    textAlign: 'center',
  },
  button: { alignSelf: 'stretch', marginTop: Spacing.md },
}))
