import { NexoErrorBoundary, NexoProvider } from '@nexckycort/nexo/react'
import { themes } from '@trimo/theme'
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  usePathname,
} from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import * as SystemUI from 'expo-system-ui'
import { useEffect } from 'react'
import { StatusBar, StyleSheet, useColorScheme } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { PortalProvider } from '@/components/ui/portal'
import { CompressQueueProvider } from '@/compress/compress-queue'
import { nexo } from '@/lib/nexo'
import { BusyOverlay } from '@/shell/busy-overlay'
import { CrashScreen } from '@/shell/crash-screen'
import { PhonePortraitLock } from '@/shell/phone-portrait-lock'
import { applyThemePreference, savedThemePreference } from '@/theme/preference'
import { ThemeScope } from '@/theme/theme-scope'

void SplashScreen.preventAutoHideAsync()
SplashScreen.setOptions({ fade: false, duration: 0 })

applyThemePreference(savedThemePreference())

const navigationThemes = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: themes.light.background,
      card: themes.light.card,
      text: themes.light.foreground,
      border: themes.light.border,
      primary: themes.light.primary,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: themes.dark.background,
      card: themes.dark.card,
      text: themes.dark.foreground,
      border: themes.dark.border,
      primary: themes.dark.primary,
    },
  },
}

export const unstable_settings = { initialRouteName: '(tabs)' }

const CAMERA = {
  gestureEnabled: false,
  animation: 'slide_from_bottom',
} as const

export default function RootLayout() {
  const pathname = usePathname()
  const name = useColorScheme() === 'light' ? 'light' : 'dark'
  const background = themes[name].background
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(background)
  }, [background])
  useEffect(() => {
    if (pathname === '/' || pathname === '/(tabs)') return
    void SplashScreen.hideAsync()
  }, [pathname])
  const sheet = {
    presentation: 'formSheet',
    sheetAllowedDetents: 'fitToContents',
    sheetGrabberVisible: true,
    contentStyle: { backgroundColor: background },
  } as const
  return (
    <GestureHandlerRootView style={styles.root}>
      <PhonePortraitLock />
      <ThemeScope name={name}>
        <ThemeProvider value={navigationThemes[name]}>
          <StatusBar
            barStyle={name === 'light' ? 'dark-content' : 'light-content'}
          />
          <NexoProvider client={nexo}>
            <NexoErrorBoundary fallback={renderCrash}>
              <PortalProvider>
                <CompressQueueProvider>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name='(tabs)' />
                    <Stack.Screen
                      name='editor/[id]'
                      options={{ gestureEnabled: false, animation: 'fade' }}
                    />
                    <Stack.Screen name='editor/export' options={sheet} />
                    <Stack.Screen name='template/[id]' />
                    <Stack.Screen
                      name='template-editor/[id]'
                      options={{ gestureEnabled: false, animation: 'fade' }}
                    />
                    <Stack.Screen name='record' options={CAMERA} />
                    <Stack.Screen name='import' options={sheet} />
                    <Stack.Screen
                      name='share'
                      options={{ animation: 'slide_from_bottom' }}
                    />
                    <Stack.Screen name='connect' />
                    <Stack.Screen name='settings' />
                    <Stack.Screen
                      name='compress'
                      options={{ ...sheet, sheetAllowedDetents: [0.65] }}
                    />
                    <Stack.Screen name='filter' options={sheet} />
                    <Stack.Screen name='feedback' />
                  </Stack>
                </CompressQueueProvider>
                <BusyOverlay />
              </PortalProvider>
            </NexoErrorBoundary>
          </NexoProvider>
        </ThemeProvider>
      </ThemeScope>
    </GestureHandlerRootView>
  )
}

const renderCrash = (props: { reset: () => void }) => (
  <CrashScreen onRetry={props.reset} />
)

const styles = StyleSheet.create({ root: { flex: 1 } })
