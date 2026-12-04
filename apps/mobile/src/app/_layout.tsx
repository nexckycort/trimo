import { DarkTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar, StyleSheet } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { PortalProvider } from '@/components/ui/portal'
import { Colors } from '@/constants/theme'

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: Colors.background },
}

export const unstable_settings = { initialRouteName: 'index' }

const SHEET = {
  presentation: 'formSheet',
  sheetAllowedDetents: 'fitToContents',
  sheetGrabberVisible: true,
  contentStyle: { backgroundColor: Colors.background },
} as const

const CAMERA = {
  gestureEnabled: false,
  animation: 'slide_from_bottom',
} as const

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={theme}>
        <StatusBar barStyle='light-content' />
        <PortalProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name='index' />
            <Stack.Screen
              name='editor/[id]'
              options={{ gestureEnabled: false, animation: 'fade' }}
            />
            <Stack.Screen name='editor/export' options={SHEET} />
            <Stack.Screen name='record' options={CAMERA} />
            <Stack.Screen name='about' options={SHEET} />
            <Stack.Screen name='import' options={SHEET} />
            <Stack.Screen name='compress' options={SHEET} />
          </Stack>
        </PortalProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({ root: { flex: 1 } })
